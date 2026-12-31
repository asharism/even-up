// Which person in a group is using the app, and how to talk to them. This is a convenience on one
// device, not proof of who did anything: names in the Sheet never depend on it.
import { type Net, simplifiedPayments } from "./balances";
import { formatCents } from "./money";
import type { GroupData, Member } from "./sheet-format";

/** What is remembered when someone doesn't want to say. No row has this ID. */
export const SKIPPED = "skipped";

/** Two accounts on one device keep separate answers. `account` is Google's ID for it, not an email. */
export const youKey = (account: string, groupId: string) => `you:${account}:${groupId}`;
export const payerKey = (account: string | null, groupId: string) => `payer:${account ?? ""}:${groupId}`;

/** `ask` is true until there is an answer, and again if the person chosen was removed. */
export function whoIsYou(
  answer: string | null,
  { members, badRows }: Pick<GroupData, "members" | "badRows">,
  editable = true,
): { you: string | null; ask: boolean } {
  if (!editable) return { you: null, ask: false };
  if (answer === SKIPPED) return { you: null, ask: false };
  if (members.some((m) => m.id === answer)) return { you: answer, ask: false };
  // A row that can't be read right now may be the one chosen, so wait until it is fixed.
  const unreadable = answer !== null && badRows.some((bad) => bad.tab === "Members");
  return { you: null, ask: members.length > 0 && !unreadable };
}

// Defaults for new entries

export function defaultPayer(members: Member[], you: string | null, lastPayer: string | null): string {
  const known = (id: string | null) => members.some((m) => m.id === id);
  return known(you) ? you! : known(lastPayer) ? lastPayer! : members[0].id;
}

/** You pay whoever you owe. If you are the one owed, someone pays you. */
export function defaultPayment(nets: Net[], you: string | null): { fromId: string; toId: string } {
  const ids = nets.map((n) => n.memberId);
  if (you === null || !ids.includes(you)) return { fromId: ids[0], toId: ids[1] };
  const due = simplifiedPayments(nets).find((t) => t.fromId === you || t.toId === you);
  return due ? { fromId: due.fromId, toId: due.toId } : { fromId: you, toId: ids.find((id) => id !== you)! };
}

// Wording

export type People = { names: Map<string, string>; you: string | null };

/** For the start of a sentence: "You" or "Ana". */
export const subject = ({ names, you }: People, id: string) => (id === you ? "You" : (names.get(id) ?? ""));
/** For the rest of a sentence: "you" or "Ana". */
export const object = ({ names, you }: People, id: string) => (id === you ? "you" : (names.get(id) ?? ""));
/** "You pay", "Ana pays". */
export const pays = ({ you }: People, id: string) => (id === you ? "pay" : "pays");

export function yourBalance(cents: number): string {
  if (cents === 0) return "You are even";
  return cents < 0 ? `You owe ${formatCents(-cents)}` : `You are owed ${formatCents(cents)}`;
}

type MaybeHeld = { onHold: boolean; amountCents: number };

function heldTotal(expenses: MaybeHeld[]) {
  const held = expenses.filter((e) => e.onHold);
  return { count: held.length, total: formatCents(held.reduce((sum, e) => sum + e.amountCents, 0)) };
}

/** Goes with any balances, so nobody takes them as complete. Null when nothing is on hold. */
export function heldNote(expenses: MaybeHeld[]): string | null {
  const { count, total } = heldTotal(expenses);
  if (count === 0) return null;
  return count === 1
    ? `Not counting 1 expense on hold, ${total}`
    : `Not counting ${count} expenses on hold, ${total} in total`;
}

/** One line for the list of groups. */
export function describeStanding(group: GroupData, nets: Net[], you: string | null, short = false): string {
  if (group.badRows.length > 0) return "Some rows need fixing";
  if (group.members.length === 0) return "No people yet";
  if (group.expenses.length + group.payments.length === 0) return "No expenses yet";
  const { count, total } = heldTotal(group.expenses);
  const suffix = count === 0 ? "" : short ? `, ${total} on hold` : `, not counting ${total} on hold`;
  const payments = simplifiedPayments(nets);
  if (payments.length === 0) return `Everyone is even${suffix}`;
  const yours = nets.find((n) => n.memberId === you);
  if (yours) return `${yourBalance(yours.cents)}${suffix}`;
  if (short) return `${payments.length} ${payments.length === 1 ? "payment" : "payments"} to settle${suffix}`;
  const people = { names: new Map(group.members.map((m) => [m.id, m.name])), you: null };
  const [{ fromId, toId, amountCents }] = payments;
  const more = payments.length - 1;
  const rest = more === 0 ? "" : `, and ${more} more ${more === 1 ? "payment" : "payments"}`;
  return `To settle: ${subject(people, fromId)} pays ${object(people, toId)} ${formatCents(amountCents)}${rest}${suffix}`;
}
