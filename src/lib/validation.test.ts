import { describe, expect, it } from "vitest";
import { type ExpenseForm, type SplitType, validateExpense, validatePayment } from "./validation";

const [ANA, BO, CY] = ["ana", "bo", "cy"];
const GROUP = [ANA, BO, CY];

function form(splitType: SplitType, values: Record<string, string>, rest: Partial<ExpenseForm> = {}) {
  return {
    description: "Dinner",
    amount: "100.00",
    date: "2026-12-28",
    payerId: ANA,
    splitType,
    entries: Object.entries(values).map(([id, value]) => ({ memberId: id, value })),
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
    expect(owed(form("equal", { ana: "", bo: "", cy: "" }))).toEqual([[ANA, 3334], [BO, 3333], [CY, 3333]]);
  });

  it("equal: people left out owe nothing and the rest cover the whole bill", () => {
    expect(owed(form("equal", { bo: "", cy: "" }))).toEqual([[BO, 5000], [CY, 5000]]);
  });

  it("gives the same result whatever order the form lists people in", () => {
    const forward = form("equal", { ana: "", bo: "", cy: "" });
    const backward = { ...forward, entries: forward.entries.toReversed() };
    expect(owed(backward)).toEqual(owed(forward));
  });

  it("exact: charges exactly what was typed", () => {
    expect(owed(form("exact", { ana: "50", bo: "30.01", cy: "19.99" }))).toEqual([
      [ANA, 5000], [BO, 3001], [CY, 1999],
    ]);
  });

  it("percent: fractional percentages still add up to the whole bill", () => {
    expect(owed(form("percent", { ana: "33.33", bo: "33.33", cy: "33.34" }, { amount: "0.10" }))).toEqual([
      [ANA, 3], [BO, 3], [CY, 4],
    ]);
  });

  it("shares: someone with two shares pays twice as much", () => {
    expect(owed(form("shares", { ana: "2", bo: "1", cy: "1" }))).toEqual([[ANA, 5000], [BO, 2500], [CY, 2500]]);
  });

  it("keeps what was typed, so reopening the expense shows the same split", () => {
    const result = validateExpense(form("percent", { ana: "62.5", bo: "37.5" }), GROUP);
    expect(result.ok && result.value.splits.map((s) => s.value)).toEqual([6250, 3750]);
  });
});

describe("expense validation", () => {
  it("refuses exact amounts that would leave part of the bill unassigned or over-assigned", () => {
    expect(errors(form("exact", { ana: "50", bo: "49.99" })).split).toBe("Amounts add up to $99.99, not $100.00.");
    expect(errors(form("exact", { ana: "50", bo: "50.01" })).split).toBe("Amounts add up to $100.01, not $100.00.");
  });

  it("refuses percentages that are not exactly 100", () => {
    expect(errors(form("percent", { ana: "50", bo: "49.99" })).split).toBe("Percentages add up to 99.99%, not 100%.");
    expect(errors(form("percent", { ana: "60", bo: "60" })).split).toContain("120.00%");
  });

  it("points at the person whose value is wrong", () => {
    expect(errors(form("exact", { ana: "100", bo: "x" }))).toHaveProperty(["split.bo"]);
    expect(errors(form("percent", { ana: "100", bo: "0" }))).toHaveProperty(["split.bo"]);
    for (const bad of ["0", "1.5", "-1", "1001", ""]) {
      expect(errors(form("shares", { ana: "1", bo: bad })), bad).toHaveProperty(["split.bo"]);
    }
  });

  it("refuses a split with nobody, a stranger, or the same person twice", () => {
    expect(errors(form("equal", {})).split).toBe("Choose at least one person.");
    expect(errors(form("equal", { ana: "", zed: "" })).split).toBeDefined();
    const twice = [{ memberId: ANA, value: "" }, { memberId: ANA, value: "" }];
    expect(errors(form("equal", {}, { entries: twice })).split).toBeDefined();
  });

  it("refuses a split type it does not know, so a bad value is never saved", () => {
    expect(errors(form("random" as SplitType, { ana: "" })).split).toBeDefined();
  });

  it("reports every bad field at once", () => {
    const bad = form("equal", { ana: "" }, { description: " ", amount: "0", date: "2026-02-30", payerId: "zed" });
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
    expect(validatePayment({ ...payment, fromId: "zed" }, GROUP)).toMatchObject({ errors: { fromId: expect.any(String) } });
  });
});
