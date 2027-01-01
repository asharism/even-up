import { describe, expect, it } from "vitest";
import { netBalances } from "./balances";
import { buildRecap, defaultPeriod, type Period, type Recap, type RecapCard, type RecapGroup } from "./recap";
import type { Expense, Payment } from "./store";

const TODAY = "2026-06-15";
let n = 0;
/** Ana, Bo and Cy by their first letters. The split is who pays how much of it. */
const expense = (date: string, description: string, payerId: string, split: Record<string, number>, onHold = false): Expense => ({
  id: `e${++n}`,
  version: 1,
  date,
  description,
  payerId,
  amountCents: Object.values(split).reduce((a, b) => a + b, 0),
  splitType: "exact",
  splits: Object.entries(split).map(([memberId, amountCents]) => ({ memberId, amountCents, value: amountCents })),
  onHold,
});
const payment = (date: string, fromId: string, toId: string, amountCents: number): Payment => ({
  id: `p${++n}`, version: 1, date, fromId, toId, amountCents,
});

const group = (expenses: Expense[], payments: Payment[] = [], canEdit = true): RecapGroup => ({
  canEdit,
  members: ["a", "b", "c"].map((id) => ({ id, version: 1, name: { a: "Ana", b: "Bo", c: "Cy" }[id]! })),
  expenses: [...expenses].sort((x, y) => y.date.localeCompare(x.date)),
  payments,
  badRows: [],
});
const card = <Id extends RecapCard["id"]>(recap: Recap, id: Id) =>
  recap.cards.find((c): c is Extract<RecapCard, { id: Id }> => c.id === id);
const ids = (recap: Recap) => recap.cards.map((c) => c.id);

// The held one and those of other years are the largest, so one that slips in changes every card.
const held = expense("2026-02-10", "Sofa", "a", { a: 500000, b: 500000 }, true);
const before = expense("2025-12-31", "Boiler", "a", { a: 300000, b: 300000 });
const after = expense("2027-01-01", "Roof", "a", { a: 400000, b: 400000 });
const inside = [
  expense("2026-01-01", "Rent", "a", { a: 30000, b: 60000, c: 10001 }),
  expense("2026-02-03", "Groceries", "b", { a: 2000, b: 3000 }),
  expense("2026-03-04", " groceries ", "a", { a: 1000, b: 1000 }),
  expense("2026-04-05", "GROCERIES", "c", { a: 500, c: 500 }),
  expense("2026-12-31", "Tickets", "a", { b: 7000, c: 7000 }), // paid, but not part of it
  expense("2026-05-06", "Dinner", "b", { b: 4000, c: 4000 }),
];
const full = group(
  [held, before, after, ...inside],
  [payment("2025-12-31", "b", "a", 9000), payment("2026-01-01", "c", "a", 1000), payment("2026-12-31", "b", "a", 2500), payment("2027-01-01", "b", "a", 7000)],
);

describe("the numbers of a year", () => {
  const recap = buildRecap(full, "a", "this-year", TODAY);

  it("counts only what is dated in it and not on hold", () => {
    expect(card(recap, "total")).toMatchObject({ cents: 130001, count: 6 });
    expect(card(recap, "biggest")?.expenses.map((e) => [e.description, e.date, e.cents])).toEqual([
      ["Rent", "2026-01-01", 100001],
      ["Tickets", "2026-12-31", 14000],
      ["Dinner", "2026-05-06", 8000],
      ["Groceries", "2026-02-03", 5000],
      [" groceries ", "2026-03-04", 2000],
    ]);
    expect(card(recap, "busiest")).toMatchObject({ unit: "month", label: "January 2026", cents: 100001, count: 1 });
    expect(card(recap, "repeats")?.items).toEqual([{ description: "GROCERIES", count: 3, cents: 8000 }]);
    expect(card(recap, "payments")).toEqual({ id: "payments", count: 2, cents: 3500 });
    expect(recap.notes).toEqual(["Not counting 1 expense on hold, $10,000.00."]);
  });

  it("keeps someone's share and what they paid up front apart", () => {
    expect(card(recap, "total")?.yours).toBe(30000 + 2000 + 1000 + 500);
    expect(card(recap, "biggest")?.expenses.map((e) => e.yours)).toEqual([30000, 0, 0, 2000, 1000]);
    // Their share is only of what they paid for, without the rest of the groceries.
    expect(card(recap, "covered")).toEqual({ id: "covered", paid: 116001, own: 31000, others: 85001 });
    expect(card(buildRecap(full, "c", "this-year", TODAY), "covered")).toMatchObject({ paid: 1000, own: 500, others: 500 });
  });

  it("ends with the balance of the group page, which is about all time", () => {
    expect(recap.cards.at(-1)?.id).toBe("today");
    const nets = netBalances(["a", "b", "c"], full.expenses, full.payments);
    for (const { memberId, cents } of nets) {
      expect(card(buildRecap(full, memberId, "this-year", TODAY), "today")?.cents).toBe(cents);
    }
    // A hold from another year still changes today's balance, so it is said there and only there.
    const other = buildRecap(full, "a", "last-year", "2027-06-15");
    expect(other.label).toBe("2026");
    const old = buildRecap(group([{ ...before, onHold: true }, ...inside]), "a", "this-year", TODAY);
    expect(old.notes).toEqual([]);
    expect(card(old, "today")?.notes).toEqual(["Not counting 1 expense on hold, $6,000.00."]);
  });

  it("says when rows were left out", () => {
    const broken = { ...full, badRows: [{ tab: "Expenses", row: 4, reason: "" }] };
    expect(buildRecap(broken, "a", "this-year", TODAY).notes).toContain("Rows that need fixing are left out.");
  });
});

describe("who sees what", () => {
  const personal = (recap: Recap) =>
    ids(recap).filter((id) => id === "covered" || id === "today").length +
    [card(recap, "total")?.yours, ...card(recap, "biggest")!.expenses.map((e) => e.yours)].filter((y) => y !== null).length;

  // A viewer may have been a member, or have answered before their access was lowered.
  it("gives a viewer nothing personal, even when a person is known", () => {
    const recap = buildRecap({ ...full, canEdit: false }, "a", "this-year", TODAY);
    expect(ids(recap)).toEqual(["total", "biggest", "busiest", "repeats", "payments"]);
    expect(personal(recap)).toBe(0);
  });

  it("gives nothing personal to someone who hasn't said who they are, or was removed", () => {
    for (const you of [null, "gone"]) {
      const recap = buildRecap(full, you, "this-year", TODAY);
      expect(ids(recap)).toEqual(["total", "biggest", "busiest", "repeats", "payments"]);
      expect(personal(recap)).toBe(0);
    }
  });

  it("names nobody", () => {
    expect(JSON.stringify(buildRecap(full, "a", "this-year", TODAY))).not.toMatch(/Ana|Bo\b|Cy/);
  });
});

describe("cards that have nothing to say", () => {
  const plain = (...dates: string[]) => dates.map((d, i) => expense(d, `Thing ${i}`, "b", { a: 100 + i, b: 100 }));

  it("are left out", () => {
    const recap = buildRecap(group(plain("2026-01-01", "2026-01-01", "2026-01-02")), "a", "this-year", TODAY);
    expect(ids(recap)).toEqual(["total", "biggest", "today"]); // paid nothing, two days, no repeats, no payments
  });

  it("include the busiest month when two are as busy", () => {
    const even = ["2026-01-01", "2026-03-01", "2026-05-01"].map((d) => expense(d, d, "b", { a: 100 }));
    expect(ids(buildRecap(group(even), "a", "this-year", TODAY))).not.toContain("busiest");
    even.push(expense("2026-03-02", "more", "b", { a: 1 }));
    expect(card(buildRecap(group(even), "a", "this-year", TODAY), "busiest")).toMatchObject({
      label: "March 2026",
      bars: [{ cents: 100 }, { cents: 0 }, { cents: 101, top: true }, { cents: 0 }, { cents: 100 }],
    });
  });

  it("compare days while everything is within three months", () => {
    const days = (last: string) => buildRecap(group(plain("2026-01-31", "2026-02-20", last)), "a", "this-year", TODAY);
    expect(card(days("2026-04-30"), "busiest")).toMatchObject({ unit: "day", label: "Apr 30, 2026", cents: 202 });
    expect(card(days("2026-05-01"), "busiest")?.unit).toBe("month");
  });

  it("are all left out under three expenses that count, but the notes stay", () => {
    const recap = buildRecap(group([...plain("2026-01-01", "2026-02-01"), held]), "a", "this-year", TODAY);
    expect(recap.cards).toEqual([]);
    expect(recap).toMatchObject({ label: "2026", notes: ["Not counting 1 expense on hold, $10,000.00."] });
  });
});

describe("the period", () => {
  const on = (...dates: string[]) => group(dates.map((d) => expense(d, d, "a", { a: 100 })));
  it.each<[string, Period, string, string[]]>([
    ["this year", "this-year", "2026-06-15", ["2025-01-01", "2026-02-01"]],
    ["last year during January", "last-year", "2026-01-31", ["2024-06-01", "2025-12-31", "2026-01-02"]],
    ["this year from February", "this-year", "2026-02-01", ["2025-01-01", "2026-02-01"]],
    ["all time for a group of under a year", "all", "2026-06-15", ["2025-06-16", "2026-06-15"]],
    ["this year once it is a year", "this-year", "2026-06-15", ["2025-06-15", "2026-06-15"]],
    ["all time when that would be empty", "all", "2026-06-15", ["2023-01-01", "2025-02-01"]],
  ])("starts with %s", (_, period, today, dates) => {
    expect(defaultPeriod(on(...dates), today)).toBe(period);
  });

  it("isn't chosen for an expense on hold", () => {
    const only = { ...held, date: "2026-02-10" };
    expect(defaultPeriod(group([only, expense("2024-01-01", "x", "a", { a: 1 }), expense("2025-06-01", "y", "a", { a: 1 })]), TODAY)).toBe("all");
  });

  it("is always shown, with the dates for all time", () => {
    const label = (...dates: string[]) => buildRecap(on(...dates), "a", "all", TODAY).label;
    expect(label("2026-03-01", "2026-03-04")).toBe("Mar 1, 2026 to Mar 4, 2026");
    expect(label("2025-09-02", "2026-12-01")).toBe("Sep 2025 to Dec 2026");
    expect(label("2026-03-01", "2026-03-01")).toBe("Mar 1, 2026"); // not "Mar 1 to Mar 1"
    expect(label()).toBe("All time");
  });
});
