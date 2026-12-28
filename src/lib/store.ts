import { and, asc, desc, eq, or } from "drizzle-orm";
import type { Db } from "./db";
import { expenses, expenseSplits, groups, members, payments } from "./schema";
import {
  type Errors,
  type ExpenseForm,
  type PaymentForm,
  type Validated,
  validateExpense,
  validateName,
  validatePayment,
} from "./validation";

/** Input the user can correct. Anything else that throws is a bug. */
export class InputError extends Error {
  constructor(readonly errors: Errors) {
    super(Object.values(errors).join(" "));
  }
}

const formError = (message: string) => new InputError({ form: message });

function unwrap<T>(result: Validated<T>): T {
  if (!result.ok) throw new InputError(result.errors);
  return result.value;
}

// Groups

export function listGroups(db: Db) {
  const allMembers = db.select().from(members).orderBy(asc(members.id)).all();
  return db
    .select()
    .from(groups)
    .orderBy(desc(groups.id))
    .all()
    .map((g) => ({
      ...g,
      memberNames: allMembers.filter((m) => m.groupId === g.id).map((m) => m.name),
    }));
}

export function getGroup(db: Db, groupId: number) {
  const group = db.select().from(groups).where(eq(groups.id, groupId)).get();
  if (!group) return null;
  const expenseRows = db
    .select()
    .from(expenses)
    .where(eq(expenses.groupId, groupId))
    .orderBy(desc(expenses.date), desc(expenses.id))
    .all();
  const splitRows = db
    .select({
      expenseId: expenseSplits.expenseId,
      memberId: expenseSplits.memberId,
      amountCents: expenseSplits.amountCents,
      value: expenseSplits.value,
    })
    .from(expenseSplits)
    .innerJoin(expenses, eq(expenses.id, expenseSplits.expenseId))
    .where(eq(expenses.groupId, groupId))
    .orderBy(asc(expenseSplits.memberId))
    .all();
  const splitsByExpense = Map.groupBy(splitRows, (s) => s.expenseId);
  return {
    ...group,
    members: groupMembers(db, groupId),
    expenses: expenseRows.map((e) => ({ ...e, splits: splitsByExpense.get(e.id) ?? [] })),
    payments: db
      .select()
      .from(payments)
      .where(eq(payments.groupId, groupId))
      .orderBy(desc(payments.date), desc(payments.id))
      .all(),
  };
}

export type Group = NonNullable<ReturnType<typeof getGroup>>;
export type Member = Group["members"][number];
export type Expense = Group["expenses"][number];
export type Payment = Group["payments"][number];

export function createGroup(db: Db, name: string): number {
  const value = unwrap(validateName(name, "group"));
  return db.insert(groups).values({ name: value }).returning().get().id;
}

export function renameGroup(db: Db, groupId: number, name: string) {
  const value = unwrap(validateName(name, "group"));
  const { changes } = db.update(groups).set({ name: value }).where(eq(groups.id, groupId)).run();
  if (changes === 0) throw formError("This group no longer exists.");
}

export function deleteGroup(db: Db, groupId: number) {
  db.transaction((tx) => {
    tx.delete(payments).where(eq(payments.groupId, groupId)).run();
    tx.delete(expenses).where(eq(expenses.groupId, groupId)).run(); // cascades to splits
    tx.delete(members).where(eq(members.groupId, groupId)).run();
    tx.delete(groups).where(eq(groups.id, groupId)).run();
  });
}

// Members

/** In the order they were added, which also decides who gets leftover cents. */
function groupMembers(db: Db, groupId: number) {
  return db
    .select()
    .from(members)
    .where(eq(members.groupId, groupId))
    .orderBy(asc(members.id))
    .all();
}

const memberIds = (db: Db, groupId: number) => groupMembers(db, groupId).map((m) => m.id);

function checkMemberName(db: Db, groupId: number, name: string, ownId?: number): string {
  const value = unwrap(validateName(name, "member"));
  const taken = groupMembers(db, groupId).some(
    (m) => m.id !== ownId && m.name.toLowerCase() === value.toLowerCase(),
  );
  if (taken) throw new InputError({ name: `${value} is already in this group.` });
  return value;
}

export function addMember(db: Db, groupId: number, name: string): number {
  const value = checkMemberName(db, groupId, name);
  if (!db.select().from(groups).where(eq(groups.id, groupId)).get()) {
    throw formError("This group no longer exists.");
  }
  return db.insert(members).values({ groupId, name: value }).returning().get().id;
}

export function renameMember(db: Db, groupId: number, memberId: number, name: string) {
  const value = checkMemberName(db, groupId, name, memberId);
  const { changes } = db
    .update(members)
    .set({ name: value })
    .where(and(eq(members.id, memberId), eq(members.groupId, groupId)))
    .run();
  if (changes === 0) throw formError("This person is no longer in the group.");
}

export function removeMember(db: Db, groupId: number, memberId: number) {
  const inUse =
    db.select().from(expenses).where(eq(expenses.payerId, memberId)).get() ??
    db.select().from(expenseSplits).where(eq(expenseSplits.memberId, memberId)).get() ??
    db
      .select()
      .from(payments)
      .where(or(eq(payments.fromId, memberId), eq(payments.toId, memberId)))
      .get();
  if (inUse) throw formError("This person is part of an expense or payment, so they can't be removed.");
  db.delete(members)
    .where(and(eq(members.id, memberId), eq(members.groupId, groupId)))
    .run();
}

// Expenses

/** Creates an expense, or replaces `expenseId` and its splits. All or nothing. */
export function saveExpense(db: Db, groupId: number, form: ExpenseForm, expenseId?: number): number {
  const { splits, ...row } = unwrap(validateExpense(form, memberIds(db, groupId)));
  return db.transaction((tx) => {
    let id: number;
    if (expenseId === undefined) {
      id = tx.insert(expenses).values({ ...row, groupId }).returning().get().id;
    } else {
      id = expenseId;
      const { changes } = tx
        .update(expenses)
        .set(row)
        .where(and(eq(expenses.id, id), eq(expenses.groupId, groupId)))
        .run();
      if (changes === 0) throw formError("This expense no longer exists.");
      tx.delete(expenseSplits).where(eq(expenseSplits.expenseId, id)).run();
    }
    tx.insert(expenseSplits).values(splits.map((s) => ({ ...s, expenseId: id }))).run();
    return id;
  });
}

export function deleteExpense(db: Db, groupId: number, expenseId: number) {
  db.delete(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.groupId, groupId)))
    .run();
}

// Payments

export function savePayment(db: Db, groupId: number, form: PaymentForm, paymentId?: number): number {
  const row = unwrap(validatePayment(form, memberIds(db, groupId)));
  if (paymentId === undefined) {
    return db.insert(payments).values({ ...row, groupId }).returning().get().id;
  }
  const { changes } = db
    .update(payments)
    .set(row)
    .where(and(eq(payments.id, paymentId), eq(payments.groupId, groupId)))
    .run();
  if (changes === 0) throw formError("This payment no longer exists.");
  return paymentId;
}

export function deletePayment(db: Db, groupId: number, paymentId: number) {
  db.delete(payments)
    .where(and(eq(payments.id, paymentId), eq(payments.groupId, groupId)))
    .run();
}
