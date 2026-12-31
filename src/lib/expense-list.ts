import type { Expense } from "@/lib/store";
import type { People } from "@/lib/you";
import { subject } from "@/lib/you";

/** Trimmed case-insensitive match on description or payer; "you" matches when the payer is you. */
export function matchesExpense(expense: Expense, query: string, people: People): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (expense.description.toLowerCase().includes(q)) return true;
  const payerName = subject(people, expense.payerId).toLowerCase();
  if (payerName.includes(q)) return true;
  if (people.you === expense.payerId && "you".includes(q)) return true;
  return false;
}

export type MonthGroup = { key: string; label: string; expenses: Expense[] };

/** Consecutive groups by calendar month (YYYY-MM), newest month first as in the sheet list. */
export function byMonth(expenses: Expense[]): MonthGroup[] {
  const groups: MonthGroup[] = [];
  let current: MonthGroup | null = null;
  for (const expense of expenses) {
    const key = expense.date.slice(0, 7);
    if (!current || current.key !== key) {
      const [y, m] = key.split("-").map(Number);
      const label = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
        new Date(Date.UTC(y, m - 1, 1)),
      );
      current = { key, label, expenses: [] };
      groups.push(current);
    }
    current.expenses.push(expense);
  }
  return groups;
}