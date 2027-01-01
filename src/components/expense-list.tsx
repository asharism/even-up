"use client";

import { ChevronRightIcon, ReceiptIcon, SearchIcon } from "lucide-react";
import { useRef, useState } from "react";
import { listRowClass } from "@/components/section-heading";
import { ExpenseDialog } from "@/components/expense-dialog";
import { PaymentDialog } from "@/components/payment-dialog";
import { DateBlock, NoRows, SectionHeading } from "@/components/section-heading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useGroup } from "@/components/use-group";
import { useYou } from "@/components/use-you";
import { byMonth, matchesExpense } from "@/lib/expense-list";
import { formatCents } from "@/lib/money";
import type { Expense } from "@/lib/store";
import { tourTarget } from "@/lib/tour";
import { cn } from "@/lib/utils";
import { type People, subject } from "@/lib/you";

export function ExpenseList({ isNew }: { isNew: boolean }) {
  const { group } = useGroup();
  const { canEdit, members, expenses, badRows } = group;
  const { people } = useYou();
  const hasBadRows = badRows.some((bad) => bad.tab === "Expenses");
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const filtered = expenses.filter((e) => matchesExpense(e, query, people));
  const months = byMonth(filtered);
  const searching = query.trim().length > 0;

  if (members.length === 0) return null;

  return (
    <section id="expense-section">
      <SectionHeading
        id="expenses"
        title={
          <>
            Expenses{" "}
            {expenses.length > 0 && <span className="font-normal text-muted-foreground">{expenses.length}</span>}
          </>
        }
        action={
          expenses.length > 8 || searching ? (
            <div className="relative w-full sm:w-64">
              <SearchIcon
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                ref={searchRef}
                type="search"
                className="pl-8"
                aria-label="Search expenses"
                placeholder="Description or who paid"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          ) : undefined
        }
      />
      {searching && (
        <p className="pt-2 text-sm text-muted-foreground" aria-live="polite">
          {filtered.length} of {expenses.length} expenses
        </p>
      )}
      <div className={cn("pt-3", searching && "min-h-dvh")}>
        {expenses.length === 0 && hasBadRows ? (
          <p className="text-sm text-muted-foreground">The only expenses here have problems. See above.</p>
        ) : expenses.length === 0 ? (
          <NoRows icon={<ReceiptIcon />} title="No expenses yet">
            {canEdit
              ? "Add the first thing someone paid for. It splits equally unless you change it."
              : "Expenses appear here once someone adds them."}
            {canEdit && members.length > 1 && isNew && (
              <div className="mt-4">
                <PaymentDialog trigger={<Button variant="outline" />}>Record payment</PaymentDialog>
              </div>
            )}
          </NoRows>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col gap-2 pt-4">
            <p className="text-sm text-muted-foreground">No expenses match “{query.trim()}”.</p>
            <Button
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => {
                setQuery("");
                searchRef.current?.focus();
              }}
            >
              Clear search
            </Button>
          </div>
        ) : (
          <div className="flex flex-col">
            {months.map((month, i) => (
              <section
                key={month.key}
                aria-labelledby={`month-${month.key}`}
                className={cn(i > 0 && "border-t pt-3 pb-3")}
              >
                <div className="lg:grid lg:grid-cols-[9rem_minmax(0,1fr)] min-[112.5rem]:grid-cols-[14rem_minmax(0,1fr)] lg:gap-x-6">
                  <h3
                    id={`month-${month.key}`}
                    className="sticky top-14 z-10 bg-background py-2 text-sm font-semibold lg:top-[4.5rem] lg:self-start lg:pt-2.5"
                  >
                    {month.label}
                  </h3>
                  <ul className="flex flex-col divide-y">
                    {month.expenses.map((expense) => (
                      <li key={expense.id}>
                        <ExpenseDialog
                          expense={expense}
                          trigger={<button {...tourTarget("first-expense")} type="button" className={listRowClass} />}
                        >
                          <ExpenseRow expense={expense} people={people} />
                        </ExpenseDialog>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function ExpenseRow({ expense, people }: { expense: Expense; people: People }) {
  return (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className="truncate text-[0.9375rem] font-medium">{expense.description}</span>
          {expense.onHold && (
            <span className="shrink-0 rounded-md border bg-muted px-1.5 text-xs font-medium">On hold</span>
          )}
        </span>
        <span className="truncate text-sm text-muted-foreground">
          {subject(people, expense.payerId)} paid
        </span>
      </span>
      <DateBlock date={expense.date} label="weekday" />
      <span className={cn("text-[0.9375rem] font-medium tabular-nums", expense.onHold && "text-muted-foreground")}>
        {formatCents(expense.amountCents)}
      </span>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </>
  );
}
