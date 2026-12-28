// The one boundary between the UI and storage. Views receive a `Group` as props and make every
// change through `data`; to change where data lives, swap the assignment at the bottom.
import * as actions from "@/app/actions";
import type { Errors, ExpenseForm, PaymentForm, Split, SplitType } from "./validation";

export type Member = { id: number; name: string };

export type Expense = {
  id: number;
  description: string;
  amountCents: number;
  date: string;
  payerId: number;
  splitType: SplitType;
  splits: Split[];
};

export type Payment = {
  id: number;
  fromId: number;
  toId: number;
  amountCents: number;
  date: string;
};

/** Members are in the order they were added; expenses and payments are newest first. */
export type Group = {
  id: number;
  name: string;
  members: Member[];
  expenses: Expense[];
  payments: Payment[];
};

export type GroupSummary = { id: number; name: string; memberNames: string[] };

export type SaveResult = { ok: true } | { ok: false; errors: Errors };

/** Each change validates its input again and leaves the views showing the new data. */
export interface DataActions {
  /** Opens the new group. */
  createGroup(name: string): Promise<SaveResult>;
  renameGroup(groupId: number, name: string): Promise<SaveResult>;
  /** Returns to the list of groups. */
  deleteGroup(groupId: number): Promise<SaveResult>;
  addMember(groupId: number, name: string): Promise<SaveResult>;
  renameMember(groupId: number, memberId: number, name: string): Promise<SaveResult>;
  removeMember(groupId: number, memberId: number): Promise<SaveResult>;
  /** Replaces `expenseId` when given, otherwise adds an expense. */
  saveExpense(groupId: number, form: ExpenseForm, expenseId?: number): Promise<SaveResult>;
  deleteExpense(groupId: number, expenseId: number): Promise<SaveResult>;
  /** Replaces `paymentId` when given, otherwise adds a payment. */
  savePayment(groupId: number, form: PaymentForm, paymentId?: number): Promise<SaveResult>;
  deletePayment(groupId: number, paymentId: number): Promise<SaveResult>;
}

export const data: DataActions = actions;
