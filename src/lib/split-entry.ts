// What the split editor fills in and says while someone types. Saving is checked in validation.ts.
import { allocate, formatCents, hundredthsToText, parseCents, parseHundredths } from "./money";
import type { SplitType } from "./validation";

/** `typed` values are the user's own and are never changed for them. */
export type Person = { memberId: string; name: string; included: boolean; value: string; typed: boolean };

const parserFor = (type: SplitType) => (type === "exact" ? parseCents : parseHundredths);
const totalFor = (type: SplitType, amount: string) => (type === "exact" ? parseCents(amount) : 100_00);

function assigned(type: SplitType, people: Person[]): number {
  return people.reduce((sum, p) => sum + (p.included ? (parserFor(type)(p.value) ?? 0) : 0), 0);
}

/** Splits whatever the typed values leave over equally between everyone else taking part. */
export function shareRest(type: SplitType, people: Person[], amount: string): Person[] {
  if (type !== "exact" && type !== "percent") return people;
  const others = people.filter((p) => p.included && !p.typed);
  const total = totalFor(type, amount);
  const rest = total === null ? 0 : total - assigned(type, people.filter((p) => p.typed));
  const parts = rest > 0 && others.length > 0 ? allocate(rest, others.map(() => 1)) : [];
  return people.map((p) => {
    const i = others.indexOf(p);
    return i < 0 ? p : { ...p, value: parts[i] ? hundredthsToText(parts[i]) : "" };
  });
}

/** Starts a split from the equal one, so the user only types what differs. */
export function startSplit(type: SplitType, people: Person[], amount: string): Person[] {
  const value = type === "shares" ? "1" : "";
  const fresh = people.map((p) => ({ ...p, value: p.included ? value : "", typed: false }));
  return shareRest(type, fresh, amount);
}

/** How far the amounts or percentages are from the total; null when that doesn't apply. */
export function remaining(
  type: SplitType,
  people: Person[],
  amount: string,
): { text: string; done: boolean } | null {
  const total = totalFor(type, amount);
  if ((type !== "exact" && type !== "percent") || total === null) return null;
  const left = total - assigned(type, people);
  if (left === 0) return { text: "Everything is assigned.", done: true };
  const text = type === "exact" ? formatCents(Math.abs(left)) : `${hundredthsToText(Math.abs(left))}%`;
  return { text: left > 0 ? `${text} left to assign.` : `${text} too much.`, done: false };
}
