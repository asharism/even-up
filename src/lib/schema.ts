import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { SPLIT_TYPES } from "./validation";

export const groups = sqliteTable("groups", {
  id: integer().primaryKey({ autoIncrement: true }),
  name: text().notNull(),
});

export const members = sqliteTable(
  "members",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    groupId: integer("group_id").notNull().references(() => groups.id),
    name: text().notNull(),
  },
  (t) => [index("members_group").on(t.groupId)],
);

export const expenses = sqliteTable(
  "expenses",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    groupId: integer("group_id").notNull().references(() => groups.id),
    payerId: integer("payer_id").notNull().references(() => members.id),
    description: text().notNull(),
    amountCents: integer("amount_cents").notNull(),
    /** Calendar date, YYYY-MM-DD. */
    date: text().notNull(),
    splitType: text("split_type", { enum: SPLIT_TYPES }).notNull(),
  },
  (t) => [
    index("expenses_group").on(t.groupId),
    check("expenses_amount_positive", sql`${t.amountCents} > 0`),
  ],
);

export const expenseSplits = sqliteTable(
  "expense_splits",
  {
    expenseId: integer("expense_id")
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    memberId: integer("member_id").notNull().references(() => members.id),
    amountCents: integer("amount_cents").notNull(),
    /** What the user entered: cents, hundredths of a percent, or shares. Null when equal. */
    value: integer(),
  },
  (t) => [
    primaryKey({ columns: [t.expenseId, t.memberId] }),
    check("expense_splits_amount_not_negative", sql`${t.amountCents} >= 0`),
  ],
);

export const payments = sqliteTable(
  "payments",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    groupId: integer("group_id").notNull().references(() => groups.id),
    fromId: integer("from_id").notNull().references(() => members.id),
    toId: integer("to_id").notNull().references(() => members.id),
    amountCents: integer("amount_cents").notNull(),
    date: text().notNull(),
  },
  (t) => [
    index("payments_group").on(t.groupId),
    check("payments_amount_positive", sql`${t.amountCents} > 0`),
    check("payments_two_people", sql`${t.fromId} <> ${t.toId}`),
  ],
);
