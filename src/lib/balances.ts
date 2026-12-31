type ExpenseLike = {
  payerId: string;
  amountCents: number;
  /** Counts for nothing here, so that no caller has to remember to leave it out. */
  onHold: boolean;
  splits: { memberId: string; amountCents: number }[];
};
type PaymentLike = { fromId: string; toId: string; amountCents: number };

export type Transfer = { fromId: string; toId: string; amountCents: number };
export type Net = { memberId: string; cents: number };

/** Positive: the group owes this member. Negative: the member owes the group. Sums to zero. */
export function netBalances(
  memberIds: string[],
  expenses: ExpenseLike[],
  payments: PaymentLike[],
): Net[] {
  const net = new Map(memberIds.map((id) => [id, 0]));
  const add = (id: string, cents: number) => net.set(id, net.get(id)! + cents);
  for (const expense of expenses) {
    if (expense.onHold) continue;
    add(expense.payerId, expense.amountCents);
    for (const split of expense.splits) add(split.memberId, -split.amountCents);
  }
  for (const payment of payments) {
    add(payment.fromId, payment.amountCents);
    add(payment.toId, -payment.amountCents);
  }
  return memberIds.map((memberId) => ({ memberId, cents: net.get(memberId)! }));
}

/** Who owes whom from the actual expenses and payments, netted within each pair only. */
export function directDebts(
  memberIds: string[],
  expenses: ExpenseLike[],
  payments: PaymentLike[],
): Transfer[] {
  const owed = new Map<string, number>();
  const add = (from: string, to: string, cents: number) =>
    owed.set(`${from}>${to}`, (owed.get(`${from}>${to}`) ?? 0) + cents);
  for (const expense of expenses) {
    if (expense.onHold) continue;
    for (const split of expense.splits) add(split.memberId, expense.payerId, split.amountCents);
  }
  for (const payment of payments) add(payment.toId, payment.fromId, payment.amountCents);

  const debts: Transfer[] = [];
  memberIds.forEach((a, i) => {
    for (const b of memberIds.slice(i + 1)) {
      const cents = (owed.get(`${a}>${b}`) ?? 0) - (owed.get(`${b}>${a}`) ?? 0);
      if (cents > 0) debts.push({ fromId: a, toId: b, amountCents: cents });
      if (cents < 0) debts.push({ fromId: b, toId: a, amountCents: -cents });
    }
  });
  return debts;
}

/**
 * Payments that clear every balance: the largest debtor pays the largest creditor, repeatedly.
 * Each payment settles at least one person, so n people need at most n − 1.
 */
export function simplifiedPayments(nets: Net[]): Transfer[] {
  const left = nets.map((n) => ({ ...n }));
  const transfers: Transfer[] = [];
  for (;;) {
    let debtor = left[0];
    let creditor = left[0];
    for (const n of left) {
      if (n.cents < debtor.cents) debtor = n;
      if (n.cents > creditor.cents) creditor = n;
    }
    if (!debtor || debtor.cents === 0) return transfers;
    const amountCents = Math.min(-debtor.cents, creditor.cents);
    transfers.push({ fromId: debtor.memberId, toId: creditor.memberId, amountCents });
    debtor.cents += amountCents;
    creditor.cents -= amountCents;
  }
}
