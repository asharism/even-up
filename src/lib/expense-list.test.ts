import { describe, expect, it } from "vitest";
import { byMonth, matchesExpense } from "./expense-list";
import type { Expense } from "./store";

const people = {
  names: new Map([
    ["a", "Ana"],
    ["b", "Bo"],
  ]),
  you: "a",
};

const expense = (over: Partial<Expense> & Pick<Expense, "id">): Expense => ({
  version: 1,
  description: "Dinner",
  amountCents: 100,
  date: "2026-12-28",
  payerId: "b",
  splitType: "equal",
  splits: [],
  onHold: false,
  ...over,
});

describe("matchesExpense", () => {
  // Search is local; it must not depend on how many expenses exist.
  it("matches description and payer name case-insensitively", () => {
    expect(matchesExpense(expense({ id: "1", description: "Groceries", payerId: "b" }), "gro", people)).toBe(true);
    expect(matchesExpense(expense({ id: "2", description: "X", payerId: "b" }), "bo", people)).toBe(true);
  });

  it('matches "you" when the payer is you', () => {
    expect(matchesExpense(expense({ id: "1", payerId: "a" }), "you", people)).toBe(true);
    expect(matchesExpense(expense({ id: "1", payerId: "b" }), "you", people)).toBe(false);
  });
});

describe("byMonth", () => {
  it("groups consecutive expenses by month with readable labels", () => {
    const list = [
      expense({ id: "1", date: "2026-12-29" }),
      expense({ id: "2", date: "2026-12-28" }),
      expense({ id: "3", date: "2026-11-15" }),
    ];
    expect(byMonth(list).map((g) => ({ key: g.key, count: g.expenses.length, label: g.label }))).toEqual([
      { key: "2026-12", count: 2, label: "December 2026" },
      { key: "2026-11", count: 1, label: "November 2026" },
    ]);
  });
});