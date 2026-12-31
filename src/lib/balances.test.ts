import { describe, expect, it } from "vitest";
import { directDebts, type Net, netBalances, simplifiedPayments, type Transfer } from "./balances";
import { allocate } from "./money";

const [ANA, BO, CY, DEE] = ["ana", "bo", "cy", "dee"];

function expense(payerId: string, amountCents: number, participants: string[]) {
  const parts = allocate(amountCents, participants.map(() => 1));
  return {
    payerId,
    amountCents,
    onHold: false,
    splits: participants.map((memberId, i) => ({ memberId, amountCents: parts[i] })),
  };
}

const cents = (nets: Net[]) => nets.map((n) => n.cents);

/** What the balances would be once everyone made these transfers. */
function after(nets: Net[], transfers: Transfer[]) {
  const left = new Map(nets.map((n) => [n.memberId, n.cents]));
  for (const t of transfers) {
    left.set(t.fromId, left.get(t.fromId)! + t.amountCents);
    left.set(t.toId, left.get(t.toId)! - t.amountCents);
  }
  return [...left.values()];
}

// A trip with uneven cents, a payer who isn't a participant, and part payments.
const trip = [ANA, BO, CY, DEE];
const tripExpenses = [
  expense(ANA, 10000, [ANA, BO, CY]),
  expense(BO, 4999, trip),
  expense(CY, 101, [ANA, DEE]),
  expense(DEE, 77777, trip),
];
const tripPayments = [
  { fromId: ANA, toId: DEE, amountCents: 5000 },
  { fromId: BO, toId: ANA, amountCents: 1 },
];

describe("netBalances", () => {
  it("credits the payer with everything except their own share", () => {
    const nets = netBalances([ANA, BO, CY], [expense(ANA, 10000, [ANA, BO, CY])], []);
    expect(cents(nets)).toEqual([6666, -3333, -3333]);
  });

  it("credits the whole bill to a payer who did not take part", () => {
    expect(cents(netBalances([ANA, BO], [expense(ANA, 500, [BO])], []))).toEqual([500, -500]);
  });

  it("always sums to zero, since every cent owed is owed to someone", () => {
    const nets = netBalances(trip, tripExpenses, tripPayments);
    expect(cents(nets).reduce((a, b) => a + b, 0)).toBe(0);
  });

  it("a payment moves both people toward zero", () => {
    const dinner = [expense(ANA, 10000, [ANA, BO, CY])];
    const paid = [{ fromId: BO, toId: ANA, amountCents: 3333 }];
    expect(cents(netBalances([ANA, BO, CY], dinner, paid))).toEqual([3333, 0, -3333]);
  });
});

describe("directDebts", () => {
  it("offsets what two people owe each other", () => {
    const both = [expense(ANA, 1000, [ANA, BO]), expense(BO, 400, [ANA, BO])];
    expect(directDebts([ANA, BO], both, [])).toEqual([{ fromId: BO, toId: ANA, amountCents: 300 }]);
  });

  it("does not reroute debts through a third person", () => {
    // Bo owes Ana and Cy owes Bo; directly, those are still two separate debts.
    const chain = [expense(ANA, 1000, [BO]), expense(BO, 1000, [CY])];
    expect(directDebts([ANA, BO, CY], chain, [])).toEqual([
      { fromId: BO, toId: ANA, amountCents: 1000 },
      { fromId: CY, toId: BO, amountCents: 1000 },
    ]);
  });

  it("turns an overpayment into a debt the other way", () => {
    const paid = [{ fromId: BO, toId: ANA, amountCents: 700 }];
    expect(directDebts([ANA, BO], [expense(ANA, 1000, [ANA, BO])], paid)).toEqual([
      { fromId: ANA, toId: BO, amountCents: 200 },
    ]);
  });

  it("agrees with the net balances: paying every debt settles everyone", () => {
    const nets = netBalances(trip, tripExpenses, tripPayments);
    expect(after(nets, directDebts(trip, tripExpenses, tripPayments))).toEqual([0, 0, 0, 0]);
  });
});

describe("an expense on hold", () => {
  it("counts for nothing in either view, while everything else still counts", () => {
    const lunch = expense(BO, 3000, [ANA, BO]);
    const held = { ...expense(ANA, 10000, [ANA, BO, CY]), onHold: true };
    expect(netBalances([ANA, BO, CY], [lunch, held], [])).toEqual(netBalances([ANA, BO, CY], [lunch], []));
    expect(directDebts([ANA, BO, CY], [lunch, held], [])).toEqual([{ fromId: ANA, toId: BO, amountCents: 1500 }]);
  });
});

describe("simplifiedPayments", () => {
  it("collapses a chain of debts into one payment", () => {
    const chain = [expense(ANA, 1000, [BO]), expense(BO, 1000, [CY])];
    expect(simplifiedPayments(netBalances([ANA, BO, CY], chain, []))).toEqual([
      { fromId: CY, toId: ANA, amountCents: 1000 },
    ]);
  });

  it("settles everyone with at most one payment fewer than there are people", () => {
    const nets = netBalances(trip, tripExpenses, tripPayments);
    const transfers = simplifiedPayments(nets);
    expect(after(nets, transfers)).toEqual([0, 0, 0, 0]);
    expect(transfers.length).toBeLessThanOrEqual(trip.length - 1);
    expect(transfers.every((t) => t.amountCents > 0)).toBe(true);
  });

  it("asks for nothing when everyone is even or the group is empty", () => {
    expect(simplifiedPayments([{ memberId: ANA, cents: 0 }])).toEqual([]);
    expect(simplifiedPayments([])).toEqual([]);
  });
});
