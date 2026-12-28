import { describe, expect, it } from "vitest";
import { type ExpenseForm, type SplitType, validateExpense, validatePayment } from "./validation";

const [ANA, BO, CY] = [1, 2, 3];
const GROUP = [ANA, BO, CY];

function form(splitType: SplitType, values: Record<number, string>, rest: Partial<ExpenseForm> = {}) {
  return {
    description: "Dinner",
    amount: "100.00",
    date: "2026-12-28",
    payerId: ANA,
    splitType,
    entries: Object.entries(values).map(([id, value]) => ({ memberId: Number(id), value })),
    ...rest,
  };
}

function owed(f: ExpenseForm) {
  const result = validateExpense(f, GROUP);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.value.splits.map((s) => [s.memberId, s.amountCents]);
}

function errors(f: ExpenseForm) {
  const result = validateExpense(f, GROUP);
  return result.ok ? {} : result.errors;
}

describe("split types", () => {
  it("equal: shares the total and gives the odd cent to the first member", () => {
    expect(owed(form("equal", { 1: "", 2: "", 3: "" }))).toEqual([[ANA, 3334], [BO, 3333], [CY, 3333]]);
  });

  it("equal: people left out owe nothing and the rest cover the whole bill", () => {
    expect(owed(form("equal", { 2: "", 3: "" }))).toEqual([[BO, 5000], [CY, 5000]]);
  });

  it("gives the same result whatever order the form lists people in", () => {
    const forward = form("equal", { 1: "", 2: "", 3: "" });
    const backward = { ...forward, entries: forward.entries.toReversed() };
    expect(owed(backward)).toEqual(owed(forward));
  });

  it("exact: charges exactly what was typed", () => {
    expect(owed(form("exact", { 1: "50", 2: "30.01", 3: "19.99" }))).toEqual([
      [ANA, 5000], [BO, 3001], [CY, 1999],
    ]);
  });

  it("percent: fractional percentages still add up to the whole bill", () => {
    expect(owed(form("percent", { 1: "33.33", 2: "33.33", 3: "33.34" }, { amount: "0.10" }))).toEqual([
      [ANA, 3], [BO, 3], [CY, 4],
    ]);
  });

  it("shares: someone with two shares pays twice as much", () => {
    expect(owed(form("shares", { 1: "2", 2: "1", 3: "1" }))).toEqual([[ANA, 5000], [BO, 2500], [CY, 2500]]);
  });

  it("keeps what was typed, so reopening the expense shows the same split", () => {
    const result = validateExpense(form("percent", { 1: "62.5", 2: "37.5" }), GROUP);
    expect(result.ok && result.value.splits.map((s) => s.value)).toEqual([6250, 3750]);
  });
});

describe("expense validation", () => {
  it("refuses exact amounts that would leave part of the bill unassigned or over-assigned", () => {
    expect(errors(form("exact", { 1: "50", 2: "49.99" })).split).toBe("Amounts add up to $99.99, not $100.00.");
    expect(errors(form("exact", { 1: "50", 2: "50.01" })).split).toBe("Amounts add up to $100.01, not $100.00.");
  });

  it("refuses percentages that are not exactly 100", () => {
    expect(errors(form("percent", { 1: "50", 2: "49.99" })).split).toBe("Percentages add up to 99.99%, not 100%.");
    expect(errors(form("percent", { 1: "60", 2: "60" })).split).toContain("120.00%");
  });

  it("points at the person whose value is wrong", () => {
    expect(errors(form("exact", { 1: "100", 2: "x" }))).toHaveProperty(["split.2"]);
    expect(errors(form("percent", { 1: "100", 2: "0" }))).toHaveProperty(["split.2"]);
    for (const bad of ["0", "1.5", "-1", "1001", ""]) {
      expect(errors(form("shares", { 1: "1", 2: bad })), bad).toHaveProperty(["split.2"]);
    }
  });

  it("refuses a split with nobody, a stranger, or the same person twice", () => {
    expect(errors(form("equal", {})).split).toBe("Choose at least one person.");
    expect(errors(form("equal", { 1: "", 99: "" })).split).toBeDefined();
    const twice = [{ memberId: ANA, value: "" }, { memberId: ANA, value: "" }];
    expect(errors(form("equal", {}, { entries: twice })).split).toBeDefined();
  });

  it("refuses a split type it does not know, since requests can bypass the form", () => {
    expect(errors(form("random" as SplitType, { 1: "" })).split).toBeDefined();
  });

  it("reports every bad field at once", () => {
    const bad = form("equal", { 1: "" }, { description: " ", amount: "0", date: "2026-02-30", payerId: 99 });
    expect(Object.keys(errors(bad)).sort()).toEqual(["amount", "date", "description", "payerId"]);
  });
});

describe("payment validation", () => {
  const payment = { fromId: BO, toId: ANA, amount: "20", date: "2026-12-28" };

  it("accepts a payment between two members", () => {
    expect(validatePayment(payment, GROUP)).toMatchObject({ ok: true, value: { amountCents: 2000 } });
  });

  it("refuses paying yourself or someone outside the group, which would corrupt balances", () => {
    expect(validatePayment({ ...payment, toId: BO }, GROUP)).toMatchObject({ errors: { toId: expect.any(String) } });
    expect(validatePayment({ ...payment, fromId: 99 }, GROUP)).toMatchObject({ errors: { fromId: expect.any(String) } });
  });
});
