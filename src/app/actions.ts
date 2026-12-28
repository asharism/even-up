"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import * as store from "@/lib/store";
import type { Errors, ExpenseForm, PaymentForm } from "@/lib/validation";

export type ActionResult = { ok: true } | { ok: false; errors: Errors };

function run(change: () => void): ActionResult {
  try {
    change();
  } catch (error) {
    if (error instanceof store.InputError) return { ok: false, errors: error.errors };
    throw error;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function createGroup(name: string): Promise<ActionResult> {
  let id = 0;
  const result = run(() => {
    id = store.createGroup(getDb(), name);
  });
  if (!result.ok) return result;
  redirect(`/groups/${id}`);
}

export async function renameGroup(groupId: number, name: string) {
  return run(() => store.renameGroup(getDb(), groupId, name));
}

export async function deleteGroup(groupId: number): Promise<ActionResult> {
  run(() => store.deleteGroup(getDb(), groupId));
  redirect("/");
}

export async function addMember(groupId: number, name: string) {
  return run(() => store.addMember(getDb(), groupId, name));
}

export async function renameMember(groupId: number, memberId: number, name: string) {
  return run(() => store.renameMember(getDb(), groupId, memberId, name));
}

export async function removeMember(groupId: number, memberId: number) {
  return run(() => store.removeMember(getDb(), groupId, memberId));
}

export async function saveExpense(groupId: number, form: ExpenseForm, expenseId?: number) {
  return run(() => store.saveExpense(getDb(), groupId, form, expenseId));
}

export async function deleteExpense(groupId: number, expenseId: number) {
  return run(() => store.deleteExpense(getDb(), groupId, expenseId));
}

export async function savePayment(groupId: number, form: PaymentForm, paymentId?: number) {
  return run(() => store.savePayment(getDb(), groupId, form, paymentId));
}

export async function deletePayment(groupId: number, paymentId: number) {
  return run(() => store.deletePayment(getDb(), groupId, paymentId));
}
