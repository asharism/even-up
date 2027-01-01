// Everything the app does to groups. Each group is one spreadsheet; its name is the file's name.
import { netBalances, type Net } from "./balances";
import { AppError, GoogleError, InputError } from "./errors";
import * as api from "./google/api";
import type { Cell } from "./google/api";
import { sameSession } from "./google/auth";
import { formatCents } from "./money";
import {
  columns,
  type DataTab,
  decodeGroup,
  expenseContent,
  FormatError,
  type GroupData,
  memberContent,
  newSpreadsheet,
  paymentContent,
  type RawRow,
  READ_RANGES,
  rowRange,
  START_HOLDS,
  TABS,
} from "./sheet-format";
import {
  type ExpenseForm,
  type PaymentForm,
  type Validated,
  validateExpense,
  validateName,
  validatePayment,
} from "./validation";
import { heldNote } from "./you";

export type { Expense, Member, Payment } from "./sheet-format";
export type Group = GroupData & { id: string; name: string; canEdit: boolean; canDelete: boolean; canShare: boolean };
export type GroupSummary = { id: string; name: string; shared: boolean; canEdit: boolean; modifiedTime?: string };

/**
 * Which row a save is for. A form makes a new ID when it opens and keeps it, so pressing Save again
 * after a lost connection can't add the same thing twice. `version` is the one the user was looking
 * at; leave it out for a new row.
 */
export type RowRef = { id: string; version?: number };

export const newRow = (): RowRef => ({ id: crypto.randomUUID() });

/** Google's IDs are letters, digits, - and _. Others, such as "..", would make a different Google address. */
export const isGroupId = (id: string) => /^[\w-]+$/.test(id);

/** Links to the notice tab, so that is what people see first. */
export const sheetUrl = (groupId: string) =>
  `https://docs.google.com/spreadsheets/d/${encodeURIComponent(groupId)}/edit#gid=${TABS.notice.sheetId}`;

function unwrap<T>(result: Validated<T>): T {
  if (!result.ok) throw new InputError(result.errors);
  return result.value;
}

// Groups

export async function listGroups(): Promise<GroupSummary[]> {
  const files = await api.listSpreadsheets();
  return files.map(({ id, name, ownedByMe, modifiedTime, capabilities }) => ({
    id,
    name,
    modifiedTime,
    shared: ownedByMe === false,
    canEdit: capabilities?.canEdit !== false,
  }));
}

async function readData(groupId: string): Promise<GroupData> {
  try {
    return decodeGroup(await api.readRanges(groupId, READ_RANGES));
  } catch (error) {
    if (error instanceof FormatError) throw new AppError(error.message);
    if (error instanceof GoogleError && error.kind === "rejected") {
      throw new AppError("This spreadsheet isn't an Even Up group, or one of its tabs was renamed or deleted.");
    }
    throw error;
  }
}

/** What the list of groups needs to say where a group stands, whoever is asking. */
export type Standing = { group: GroupData; nets: Net[] };

// Google allows each person 60 reads a minute, shared with saving, so a group is read again only
// after Drive says it changed or this page saved something in it.
const standings = new Map<string, { modifiedTime?: string; standing: Promise<Standing> }>();

export function loadStanding({ id, modifiedTime }: GroupSummary): Promise<Standing> {
  const known = standings.get(id);
  if (known && known.modifiedTime === modifiedTime) return known.standing;
  const entry = { modifiedTime, standing: readData(id).then((group) => ({ group, nets: netBalances(ids(group), group.expenses, group.payments) })) };
  standings.set(id, entry);
  entry.standing.catch(() => {
    if (standings.get(id) === entry) standings.delete(id);
  });
  return entry.standing;
}

export async function loadGroup(groupId: string): Promise<Group> {
  const reading = readData(groupId);
  reading.catch(() => {}); // Drive's answer about access comes first; see the await below
  const file = await api.getFile(groupId);
  if (file.trashed) throw new AppError("This group is in the Google Drive trash. Restore it there to use it again.");
  return {
    ...(await reading),
    id: file.id,
    name: file.name,
    canEdit: file.capabilities.canEdit,
    canDelete: file.capabilities.canTrash,
    canShare: file.capabilities.canShare,
  };
}

export async function createGroup(name: string, appUrl: string): Promise<string> {
  const title = unwrap(validateName(name, "group"));
  try {
    return (await api.createSpreadsheet(newSpreadsheet(title, appUrl))).spreadsheetId;
  } catch (error) {
    if (error instanceof GoogleError && error.kind === "unreachable") {
      throw new AppError("Couldn't confirm that the group was created. Check your list of groups before trying again.");
    }
    throw error;
  }
}

export async function renameGroup(groupId: string, name: string) {
  await api.updateFile(groupId, { name: unwrap(validateName(name, "group")) });
}

/** Moves the file to the owner's Drive trash. */
export async function deleteGroup(groupId: string) {
  await api.updateFile(groupId, { trashed: true });
}

// Rows

const same = (a: Cell[], b: Cell[]) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Writes one row: re-reads the Sheet, checks that nobody changed the row, then saves it in a single
 * request. `build` returns the row's content, and throws if it isn't valid for the fresh data.
 *
 * Sheets can't write "only if unchanged", so two people saving the same row within the moment
 * between the read and the write can still overwrite each other.
 */
async function writeRow(
  groupId: string,
  tab: DataTab,
  ref: RowRef,
  build: (fresh: GroupData, current: Cell[]) => Cell[],
  deleted = false,
) {
  const checkSession = sameSession();
  standings.delete(groupId);
  const fresh = await readData(groupId);
  const matches = fresh.rows[tab].get(ref.id) ?? [];
  if (matches.length > 1) {
    throw new AppError(`Two rows in the ${TABS[tab].title} tab have the same ID. Remove one in Google Sheets first.`);
  }
  const current = matches.at(0);
  const content = build(fresh, current?.content ?? []);
  const rowFor = (version: number) => [ref.id, version, deleted, ...content];
  // Saving an expense leaves its hold alone, so only the cells being written are compared.
  const isSaved = (row: RawRow | undefined, version: number) =>
    row !== undefined &&
    same([ref.id, row.version, row.deleted, ...row.content.slice(0, content.length)], rowFor(version));

  // An earlier try can have reached Google even though its answer never came back.
  if (isSaved(current, (ref.version ?? 0) + 1)) return;

  // A new row that is already there came from an earlier try, and the user has edited the form since.
  const base = ref.version ?? (current ? 1 : 0);
  if (base > 0) {
    if (!current || current.deleted === true) {
      throw new AppError("Someone else deleted this while you had it open. Nothing was saved.");
    }
    if (current.version !== base) {
      throw new AppError(
        "Someone else changed this while you had it open. Nothing was saved. Close this and open it again to see their version.",
      );
    }
  }

  checkSession();
  try {
    if (current) {
      const row = rowFor(base + 1);
      await api.writeRange(groupId, rowRange(tab, current.row, row), [row]);
    } else await api.appendRow(groupId, columns(tab), rowFor(1));
  } catch (error) {
    if (!(error instanceof GoogleError) || error.kind !== "unreachable") throw error;
    // Google may have saved it before the connection failed. Look, and never just send it again.
    const after = await readData(groupId).catch(() => null);
    if (!after) {
      throw new AppError("Couldn't confirm that this was saved. Try again; it won't be added twice.");
    }
    if (!isSaved(after.rows[tab].get(ref.id)?.at(0), base + 1)) throw error;
  }
}

const deleteRow = (groupId: string, tab: DataTab, ref: Required<RowRef>) =>
  writeRow(groupId, tab, ref, (_, current) => current, true);

const ids = (data: GroupData) => data.members.map((m) => m.id);
const names = (data: GroupData) => new Map(data.members.map((m) => [m.id, m.name]));

export function saveMember(groupId: string, name: string, ref: RowRef) {
  return writeRow(groupId, "members", ref, (fresh) => {
    const value = unwrap(validateName(name, "member"));
    const taken = fresh.members.some((m) => m.id !== ref.id && m.name.toLowerCase() === value.toLowerCase());
    if (taken) throw new InputError({ name: `${value} is already in this group.` });
    return memberContent(value);
  });
}

/** Everyone an expense or payment refers to, including rows that couldn't be read. */
export function membersInUse(data: GroupData): Set<string> {
  const mentioned = [...data.rows.expenses.values(), ...data.rows.payments.values()]
    .flat()
    .filter((row) => row.deleted !== true)
    .map((row) => row.content.join("\n"))
    .join("\n");
  return new Set(ids(data).filter((id) => mentioned.includes(id)));
}

export function removeMember(groupId: string, ref: Required<RowRef>) {
  return writeRow(
    groupId,
    "members",
    ref,
    (fresh, current) => {
      if (membersInUse(fresh).has(ref.id)) {
        throw new AppError("This person is part of an expense or payment, so they can't be removed.");
      }
      return current;
    },
    true,
  );
}

export function saveExpense(groupId: string, form: ExpenseForm, ref: RowRef) {
  return writeRow(groupId, "expenses", ref, (fresh) =>
    expenseContent(unwrap(validateExpense(form, ids(fresh))), names(fresh)),
  );
}

export const deleteExpense = (groupId: string, ref: Required<RowRef>) => deleteRow(groupId, "expenses", ref);

/** What is on hold stays in the list but counts for nothing until it is taken off. */
export async function setHold(groupId: string, onHold: boolean, ref: Required<RowRef>) {
  const checkSession = sameSession();
  const { holdColumn } = await readData(groupId);
  if (holdColumn === "in the way") {
    throw new AppError(
      "Column L of the Expenses tab in Google Sheets already has something in it. Clear that column there first, then try again.",
    );
  }
  if (holdColumn === "missing") {
    for (const { range, values } of START_HOLDS) {
      checkSession();
      await api.writeRange(groupId, range, values);
    }
  }
  checkSession();
  // The hold is the last cell of the row as it was just read.
  await writeRow(groupId, "expenses", ref, (_, current) => [...current.slice(0, -1), onHold]);
}

export function savePayment(groupId: string, form: PaymentForm, ref: RowRef) {
  return writeRow(groupId, "payments", ref, (fresh) =>
    paymentContent(unwrap(validatePayment(form, ids(fresh))), names(fresh)),
  );
}

export const deletePayment = (groupId: string, ref: Required<RowRef>) => deleteRow(groupId, "payments", ref);

/**
 * Rewrites the Balances tab for people reading the Sheet. The app never reads it. It can't follow
 * edits made by hand, so it says when it was worked out.
 */
export async function writeBalancesTab(group: Group, now = new Date()) {
  const nets = new Map(
    netBalances(ids(group), group.expenses, group.payments).map((n) => [n.memberId, n.cents]),
  );
  const held = heldNote(group.expenses);
  const leftOut = [
    group.badRows.length > 0 && `${group.badRows.length} row(s) with problems were left out. Open Even Up for details.`,
    held && `${held}.`,
  ];
  const lines: Cell[][] = [
    [`Worked out by Even Up on ${now.toISOString().slice(0, 16).replace("T", " ")} UTC. This may be out of date: it ignores edits made in this file. Open Even Up for current balances.`, "", ""],
    [leftOut.filter(Boolean).join(" "), "", ""],
    ["Person", "Standing", "Amount"],
    ...group.members.map((m) => {
      const cents = nets.get(m.id)!;
      return [m.name, cents > 0 ? "is owed" : cents < 0 ? "owes" : "even", formatCents(Math.abs(cents))];
    }),
  ];
  // Members are never erased from their tab, so this many lines also covers anyone since removed.
  const height = 3 + [...group.rows.members.values()].flat().length;
  while (lines.length < height) lines.push(["", "", ""]);
  await api.writeRange(group.id, `${TABS.balances.title}!A1:C${lines.length}`, lines);
}
