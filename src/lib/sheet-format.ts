// How a group is laid out in its spreadsheet: tabs, columns, and turning rows into data and back.
import type { Cell } from "./google/api";
import { formatCents, MAX_CENTS } from "./money";
import { type ExpenseData, isRealDate, MAX_SHARES, type PaymentData, type Split, SPLIT_TYPES } from "./validation";

export const SCHEMA_VERSION = 1;
/**
 * A group moves to this when an expense is first put on hold. Copies of the app from before holds
 * know only 1, so they ask for a reload instead of counting what is on hold.
 */
const HOLD_SCHEMA = 2;

/** Tab order in the file. The app finds tabs by title, and links to them by ID. */
export const TABS = {
  notice: { sheetId: 1, title: "Read me first" },
  members: { sheetId: 2, title: "Members" },
  expenses: { sheetId: 3, title: "Expenses" },
  payments: { sheetId: 4, title: "Payments" },
  balances: { sheetId: 5, title: "Balances" },
  about: { sheetId: 6, title: "About" },
} as const;

export type DataTab = "members" | "expenses" | "payments";

/** The first three columns of every data tab are the same. */
const COMMON = ["ID", "Version", "Deleted"];
export const HEADERS: Record<DataTab, string[]> = {
  members: [...COMMON, "Name"],
  expenses: [
    ...COMMON,
    "Date",
    "Description",
    "Amount (cents)",
    "Paid by (ID)",
    "Split type",
    "Splits (person ID, cents, entered value)",
    "Amount",
    "Summary (as last saved)",
  ],
  payments: [
    ...COMMON,
    "Date",
    "From (ID)",
    "To (ID)",
    "Amount (cents)",
    "Amount",
    "Summary (as last saved)",
  ],
};

/** One more column in Expenses, but only once the group uses holds. */
const HOLD_HEADER = "On hold";
const HOLD_COLUMN = HEADERS.expenses.length;

const letter = (columnCount: number) => String.fromCharCode(64 + columnCount);
export const columns = (tab: DataTab) => `${TABS[tab].title}!A:${letter(HEADERS[tab].length)}`;
export const rowRange = (tab: DataTab, row: number, cells: Cell[]) =>
  `${TABS[tab].title}!A${row}:${letter(cells.length)}${row}`;

/**
 * What gets a group ready for its first hold. Written one at a time and in this order, because the
 * group must stay readable, and older copies must be shut out before a hold exists, wherever it stops.
 */
export const START_HOLDS: { range: string; values: Cell[][] }[] = [
  { range: `${TABS.expenses.title}!${letter(HOLD_COLUMN + 1)}1`, values: [[HOLD_HEADER]] },
  { range: `${TABS.about.title}!B1`, values: [[HOLD_SCHEMA]] },
];

/** The order `decodeGroup` expects. */
export const READ_RANGES = [
  `${TABS.about.title}!A1:B1`,
  columns("members"),
  `${TABS.expenses.title}!A:${letter(HOLD_COLUMN + 1)}`,
  columns("payments"),
];

type Stored = { id: string; version: number };
export type Member = Stored & { name: string };
export type Expense = Stored & ExpenseData & { onHold: boolean };
export type Payment = Stored & PaymentData;

/** A row the app can't trust. It is left out of the lists and the balances. */
export type BadRow = { tab: string; row: number; reason: string };

/** A row as it is in the Sheet, valid or not. */
export type RawRow = { row: number; version: Cell; deleted: Cell; content: Cell[] };

export type GroupData = {
  /** "in the way": no holds yet, and someone typed something where that column would go. */
  holdColumn: "ready" | "missing" | "in the way";
  /** In the order they joined, which also decides who gets leftover cents. */
  members: Member[];
  /** Newest first. */
  expenses: Expense[];
  payments: Payment[];
  badRows: BadRow[];
  rows: Record<DataTab, Map<string, RawRow[]>>;
};

/** The file isn't something this version of the app can read. */
export class FormatError extends Error {}

// Writing

type Names = Map<string, string>;

export const memberContent = (name: string): Cell[] => [name];

export function expenseContent(e: ExpenseData, names: Names): Cell[] {
  const splits = e.splits.map((s) => [s.memberId, s.amountCents, s.value]);
  const shares = e.splits.map((s) => `${names.get(s.memberId)} ${formatCents(s.amountCents)}`);
  return [
    e.date,
    e.description,
    e.amountCents,
    e.payerId,
    e.splitType,
    JSON.stringify(splits),
    formatCents(e.amountCents),
    `${names.get(e.payerId)} paid. Shares: ${shares.join(", ")}`,
  ];
}

export const paymentContent = (p: PaymentData, names: Names): Cell[] => [
  p.date,
  p.fromId,
  p.toId,
  p.amountCents,
  formatCents(p.amountCents),
  `${names.get(p.fromId)} paid ${names.get(p.toId)}`,
];

// Reading

/** Thrown by a row parser; becomes the reason shown to the user. */
class BadCell extends Error {}

const isCents = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_CENTS;

function text(value: Cell, what: string, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new BadCell(`${what} is missing or isn't valid text`);
  }
  return value;
}

function date(value: Cell): string {
  if (typeof value !== "string" || !isRealDate(value)) {
    throw new BadCell("the date isn't text in the form YYYY-MM-DD");
  }
  return value;
}

function amount(cents: Cell, readable: Cell): number {
  if (!isCents(cents) || cents === 0) throw new BadCell("the amount in cents isn't a whole number above zero");
  if (readable !== formatCents(cents)) throw new BadCell("the two amount columns don't match");
  return cents;
}

type FindMember = (id: unknown, what: string) => string;

function parseSplits(value: Cell, type: ExpenseData["splitType"], total: number, member: FindMember): Split[] {
  let list: unknown;
  try {
    list = JSON.parse(String(value));
  } catch {
    // handled below
  }
  if (!Array.isArray(list) || list.length === 0) throw new BadCell("the splits can't be read");
  const splits = list.map((item): Split => {
    if (!Array.isArray(item) || item.length !== 3) throw new BadCell("the splits can't be read");
    const [id, cents, entered] = item as unknown[];
    const memberId = member(id, "the splits include");
    if (!isCents(cents)) throw new BadCell("a split isn't a whole number of cents");
    const enteredOk =
      type === "equal"
        ? entered === null
        : type === "exact"
          ? entered === cents
          : isCents(entered) && entered > 0 && (type === "percent" || entered <= MAX_SHARES);
    if (!enteredOk) throw new BadCell("a split doesn't match the split type");
    return { memberId, amountCents: cents, value: entered as number | null };
  });
  if (new Set(splits.map((s) => s.memberId)).size !== splits.length) {
    throw new BadCell("someone is in the splits twice");
  }
  if (splits.reduce((sum, s) => sum + s.amountCents, 0) !== total) {
    throw new BadCell("the splits don't add up to the amount");
  }
  if (type === "percent" && splits.reduce((sum, s) => sum + s.value!, 0) !== 100_00) {
    throw new BadCell("the percentages don't add up to 100%");
  }
  return splits;
}

function hold(value: Cell): boolean {
  if (typeof value !== "boolean" && value !== "") throw new BadCell("On hold isn't TRUE or FALSE");
  return value === true;
}

/** Checks every row. Anything wrong is reported in `badRows`, never skipped quietly or repaired. */
export function decodeGroup([about, ...tabs]: Cell[][][]): GroupData {
  const [label, schema] = about[0] ?? [];
  if (label !== "Schema version" || typeof schema !== "number") {
    throw new FormatError("This spreadsheet isn't an Even Up group, or its About tab was changed.");
  }
  if (schema !== SCHEMA_VERSION && schema !== HOLD_SCHEMA) {
    throw new FormatError("This group was saved by a different version of Even Up. Reload the page to update.");
  }
  const holds = schema === HOLD_SCHEMA;

  const badRows: BadRow[] = [];
  const rows = { members: new Map(), expenses: new Map(), payments: new Map() } as GroupData["rows"];

  function decodeTab<T>(tab: DataTab, values: Cell[][], parse: (content: Cell[]) => T): (Stored & T)[] {
    const headers = tab === "expenses" && holds ? [...HEADERS.expenses, HOLD_HEADER] : HEADERS[tab];
    const { title } = TABS[tab];
    if (headers.some((name, i) => values[0]?.[i] !== name)) {
      throw new FormatError(
        `The column headings in the ${title} tab were changed. Use File > Version history in Google Sheets to restore them.`,
      );
    }
    const found: { id: string; raw: RawRow }[] = [];
    values.slice(1).forEach((cells, i) => {
      const row = i + 2;
      if (cells.slice(0, headers.length).every((cell) => cell === "")) return; // nothing there
      const [id, version, deleted, ...content] = headers.map((_, column) => cells[column] ?? "");
      if (typeof id !== "string" || !id) {
        badRows.push({ tab: title, row, reason: "the ID is missing" });
        return;
      }
      const raw = { row, version, deleted, content };
      rows[tab].set(id, [...(rows[tab].get(id) ?? []), raw]);
      found.push({ id, raw });
    });
    return found.flatMap(({ id, raw }) => {
      try {
        if (rows[tab].get(id)!.length > 1) throw new BadCell("another row has the same ID");
        if (!Number.isInteger(raw.version) || (raw.version as number) < 1) {
          throw new BadCell("the version isn't a whole number");
        }
        if (typeof raw.deleted !== "boolean") throw new BadCell("Deleted isn't TRUE or FALSE");
        if (raw.deleted) return [];
        return [{ id, version: raw.version as number, ...parse(raw.content) }];
      } catch (error) {
        if (!(error instanceof BadCell)) throw error;
        badRows.push({ tab: title, row: raw.row, reason: error.message });
        return [];
      }
    });
  }

  const members = decodeTab("members", tabs[0], ([name]) => ({ name: text(name, "the name", 60) }));
  const memberIds = new Set(members.map((m) => m.id));
  const member: FindMember = (id, what) => {
    if (typeof id !== "string" || !memberIds.has(id)) {
      throw new BadCell(`${what} someone who isn't a valid, current row in the Members tab`);
    }
    return id;
  };

  const expenses = decodeTab("expenses", tabs[1], (cells): ExpenseData & { onHold: boolean } => {
    const [day, description, cents, payer, type, splits, readable, , held = ""] = cells;
    const splitType = SPLIT_TYPES.find((t) => t === type);
    if (!splitType) throw new BadCell("the split type isn't one Even Up knows");
    const amountCents = amount(cents, readable);
    return {
      date: date(day),
      description: text(description, "the description", 120),
      amountCents,
      payerId: member(payer, "it was paid by"),
      splitType,
      splits: parseSplits(splits, splitType, amountCents, member),
      onHold: hold(held),
    };
  });

  const payments = decodeTab("payments", tabs[2], ([day, from, to, cents, readable]): PaymentData => {
    if (from === to) throw new BadCell("it is from and to the same person");
    return {
      date: date(day),
      fromId: member(from, "it is from"),
      toId: member(to, "it is to"),
      amountCents: amount(cents, readable),
    };
  });

  // Rows are oldest first, so reversing puts the newest first among equal dates.
  const newestFirst = <T extends { date: string }>(list: T[]) =>
    list.reverse().sort((a, b) => b.date.localeCompare(a.date));
  const inTheWay =
    !holds &&
    tabs[1].some((cells, i) => {
      const value = cells[HOLD_COLUMN] ?? "";
      return value !== "" && !(i === 0 && value === HOLD_HEADER); // that heading is an earlier try's
    });
  return {
    members,
    expenses: newestFirst(expenses),
    payments: newestFirst(payments),
    badRows,
    rows,
    holdColumn: holds ? "ready" : inTheWay ? "in the way" : "missing",
  };
}

// A new spreadsheet

const cell = (value: string | number, format?: object) => ({
  userEnteredValue: typeof value === "number" ? { numberValue: value } : { stringValue: value },
  ...(format && { userEnteredFormat: format }),
});

/** The body for `spreadsheets.create`: one request makes the whole file, so it is never half made. */
export function newSpreadsheet(name: string, appUrl: string) {
  const dark = { rgbColor: { red: 0.1, green: 0.1, blue: 0.1 } };
  const yellow = { rgbColor: { red: 1, green: 0.85, blue: 0 } };
  const notice = (fontSize: number, link?: string) => ({
    backgroundColorStyle: yellow,
    horizontalAlignment: "CENTER",
    verticalAlignment: "MIDDLE",
    wrapStrategy: "WRAP",
    textFormat: {
      foregroundColorStyle: dark,
      bold: true,
      fontSize,
      ...(link && { underline: true, link: { uri: link } }),
    },
  });

  const noticeTab = {
    properties: {
      ...TABS.notice,
      index: 0,
      tabColorStyle: yellow,
      gridProperties: { rowCount: 3, columnCount: 1, hideGridlines: true },
    },
    data: [
      {
        rowData: [
          { values: [cell("Do not edit this file directly.", notice(36))] },
          { values: [cell("Make all changes in the Even Up app. Edits made here can break the group's balances.", notice(20))] },
          { values: [cell(`Open Even Up: ${appUrl}`, notice(20, appUrl))] },
        ],
        rowMetadata: [{ pixelSize: 160 }, { pixelSize: 120 }, { pixelSize: 100 }],
        columnMetadata: [{ pixelSize: 900 }],
      },
    ],
  };

  const dataTab = (tab: Exclude<keyof typeof TABS, "notice">, index: number, rows: (string | number)[][]) => ({
    properties: { ...TABS[tab], index, gridProperties: { rowCount: 100, columnCount: 12, frozenRowCount: 1 } },
    data: [
      { rowData: rows.map((values) => ({ values: values.map((v) => cell(v)) })) },
    ],
    // A warning only: anyone who can edit the file, including through the app, still can.
    protectedRanges: [
      {
        range: { sheetId: TABS[tab].sheetId },
        description: "Make changes in the Even Up app, not here.",
        warningOnly: true,
      },
    ],
  });

  return {
    properties: { title: name },
    sheets: [
      noticeTab,
      dataTab("members", 1, [HEADERS.members]),
      dataTab("expenses", 2, [HEADERS.expenses]),
      dataTab("payments", 3, [HEADERS.payments]),
      dataTab("balances", 4, [["Balances appear here after the first change made in Even Up."]]),
      dataTab("about", 5, [["Schema version", SCHEMA_VERSION]]),
    ],
  };
}
