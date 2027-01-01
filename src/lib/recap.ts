// What the Recap says about a group. Everything comes from the group that is already loaded, in exact cents.
import { netBalances } from "./balances";
import { formatDate } from "./dates";
import type { Expense, Group } from "./store";
import { heldNote } from "./you";

export type Period = "this-year" | "last-year" | "all";

/** The parts of a group it reads. */
export type RecapGroup = Pick<Group, "canEdit" | "members" | "expenses" | "payments" | "badRows">;

/** `yours` and the cards marked so are only there for a member who said who they are. */
export type RecapCard =
  | { id: "total"; cents: number; count: number; yours: number | null }
  | { id: "biggest"; expenses: { id: string; description: string; date: string; cents: number; yours: number | null }[] }
  | { id: "covered"; paid: number; own: number; others: number } // yours
  | { id: "busiest"; unit: "month" | "day"; label: string; cents: number; count: number; bars: { cents: number; top: boolean }[] }
  | { id: "repeats"; items: { description: string; count: number; cents: number }[] }
  | { id: "payments"; count: number; cents: number }
  | { id: "today"; cents: number; notes: string[] }; // yours

export type Recap = {
  /** "2026", or the days or months that all time covers. */
  label: string;
  /** What the numbers leave out. */
  notes: string[];
  /** How many expenses on hold are in the period. */
  held: number;
  /** Empty when there is too little to tell. */
  cards: RecapCard[];
};

const ENOUGH = 3; // expenses, months or days with any, or times something came up
const ROWS = 5; // more can't be read at a glance

const sum = (amounts: number[]) => amounts.reduce((a, b) => a + b, 0);

/** Whether the dates are less than this many months apart. Days of the month compare well enough as text. */
function within(months: number, first: string, last: string): boolean {
  const [year, month, day] = first.split("-");
  const count = Number(year) * 12 + Number(month) - 1 + months;
  const end = `${String(Math.floor(count / 12)).padStart(4, "0")}-${String((count % 12) + 1).padStart(2, "0")}-${day}`;
  return last < end;
}

const monthName = (month: string, style: "long" | "short" = "long") =>
  new Intl.DateTimeFormat("en-US", { month: style, year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));

/** First and last date of the expenses, in any order. */
function span(expenses: Expense[]): [string, string] {
  const dates = expenses.map((e) => e.date).sort();
  return [dates[0], dates[dates.length - 1]];
}

function inPeriod(period: Period, today: string) {
  const year = Number(today.slice(0, 4)) - (period === "last-year" ? 1 : 0);
  return ({ date }: { date: string }) => period === "all" || date.startsWith(`${year}-`);
}

export function defaultPeriod({ expenses }: Pick<RecapGroup, "expenses">, today: string): Period {
  const counted = expenses.filter((e) => !e.onHold);
  const period = today.slice(5, 7) === "01" ? "last-year" : "this-year";
  if (!counted.some(inPeriod(period, today))) return "all";
  return within(12, ...span(counted)) ? "all" : period;
}

/** The month or day with the highest total, unless that says little: too few of them, or a tie. */
function busiest(expenses: Expense[]): RecapCard | null {
  const [first, last] = span(expenses);
  const unit = within(3, first, last) ? "day" : "month";
  const length = unit === "day" ? 10 : 7;
  const totals = new Map<string, { cents: number; count: number }>();
  for (const { date, amountCents } of expenses) {
    const key = date.slice(0, length);
    const { cents, count } = totals.get(key) ?? { cents: 0, count: 0 };
    totals.set(key, { cents: cents + amountCents, count: count + 1 });
  }
  const [top, second] = [...totals].sort(([, a], [, b]) => b.cents - a.cents);
  if (totals.size < ENOUGH || top[1].cents === second[1].cents) return null;

  // The quiet ones in between have a place too, or the picture would be wrong.
  const bars = [];
  const step = new Date(`${first.slice(0, length)}${unit === "day" ? "" : "-01"}T00:00:00Z`);
  for (;;) {
    const key = step.toISOString().slice(0, length);
    bars.push({ cents: totals.get(key)?.cents ?? 0, top: key === top[0] });
    if (key >= last.slice(0, length)) break;
    if (unit === "day") step.setUTCDate(step.getUTCDate() + 1);
    else step.setUTCMonth(step.getUTCMonth() + 1);
  }
  return { id: "busiest", unit, label: unit === "day" ? formatDate(top[0]) : monthName(top[0]), ...top[1], bars };
}

function repeats(expenses: Expense[]) {
  const same = new Map<string, { description: string; count: number; cents: number }>();
  for (const { description, amountCents } of expenses) {
    const key = description.trim().toLowerCase();
    const found = same.get(key) ?? { description: description.trim(), count: 0, cents: 0 };
    same.set(key, { ...found, count: found.count + 1, cents: found.cents + amountCents });
  }
  return [...same.values()]
    .filter((s) => s.count >= ENOUGH)
    .sort((a, b) => b.count - a.count || b.cents - a.cents)
    .slice(0, ROWS);
}

/** `you` is ignored for a viewer, who is never part of a split. */
export function buildRecap(group: RecapGroup, you: string | null, period: Period, today: string): Recap {
  const me = group.canEdit && group.members.some((m) => m.id === you) ? you : null;
  const shareOf = (e: Expense) => sum(e.splits.filter((s) => s.memberId === me).map((s) => s.amountCents));
  const unreadable = group.badRows.length > 0 ? ["Rows that need fixing are left out."] : [];
  const notesFor = (expenses: Expense[]) => {
    const held = heldNote(expenses);
    return [...(held ? [`${held}.`] : []), ...unreadable];
  };

  const dated = group.expenses.filter(inPeriod(period, today));
  const counted = dated.filter((e) => !e.onHold);
  const payments = group.payments.filter(inPeriod(period, today));
  const year = Number(today.slice(0, 4));
  const recap: Recap = {
    label: period === "this-year" ? `${year}` : period === "last-year" ? `${year - 1}` : "All time",
    notes: notesFor(dated),
    held: dated.length - counted.length,
    cards: [],
  };
  if (period === "all" && counted.length > 0) {
    const [first, last] = span(counted);
    const name = (date: string) => (within(3, first, last) ? formatDate(date) : monthName(date.slice(0, 7), "short"));
    recap.label = first === last ? name(first) : `${name(first)} to ${name(last)}`;
  }
  if (counted.length < ENOUGH) return recap;

  const { cards } = recap;
  cards.push({
    id: "total",
    cents: sum(counted.map((e) => e.amountCents)),
    count: counted.length,
    yours: me === null ? null : sum(counted.map(shareOf)),
  });
  cards.push({
    id: "biggest",
    // They come newest first, and sorting keeps that order between equal amounts.
    expenses: [...counted]
      .sort((a, b) => b.amountCents - a.amountCents)
      .slice(0, ROWS)
      .map((e) => ({ id: e.id, description: e.description, date: e.date, cents: e.amountCents, yours: me === null ? null : shareOf(e) })),
  });
  const covered = counted.filter((e) => e.payerId === me);
  if (covered.length > 0) {
    const paid = sum(covered.map((e) => e.amountCents));
    const own = sum(covered.map(shareOf));
    cards.push({ id: "covered", paid, own, others: paid - own });
  }
  const top = busiest(counted);
  if (top) cards.push(top);
  const items = repeats(counted);
  if (items.length > 0) cards.push({ id: "repeats", items });
  if (payments.length > 0) {
    cards.push({ id: "payments", count: payments.length, cents: sum(payments.map((p) => p.amountCents)) });
  }
  if (me) {
    const nets = netBalances(group.members.map((m) => m.id), group.expenses, group.payments);
    cards.push({ id: "today", cents: nets.find((n) => n.memberId === me)!.cents, notes: notesFor(group.expenses) });
  }
  return recap;
}

export const countOf = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;
