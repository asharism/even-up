"use client";

import { ArrowLeftIcon, HandCoinsIcon, PencilIcon, PlusIcon, ReceiptIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { DeleteDialog } from "@/components/delete-dialog";
import { ExpenseDialog } from "@/components/expense-dialog";
import { MembersCard } from "@/components/members-card";
import { NameDialog } from "@/components/name-dialog";
import { PaymentDialog } from "@/components/payment-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { directDebts, netBalances, simplifiedPayments, type Transfer } from "@/lib/balances";
import { data, type Group } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { formatCents } from "@/lib/money";

const SPLIT_LABELS = {
  equal: "split equally",
  exact: "split by amounts",
  percent: "split by percent",
  shares: "split by shares",
};

export function GroupView({ group }: { group: Group }) {
  const { id: groupId, members, expenses, payments } = group;
  const ids = members.map((m) => m.id);
  const names = new Map(members.map((m) => [m.id, m.name]));
  const nets = netBalances(ids, expenses, payments);
  const settled = nets.every((n) => n.cents === 0);
  const inUse = new Set([
    ...expenses.flatMap((e) => [e.payerId, ...e.splits.map((s) => s.memberId)]),
    ...payments.flatMap((p) => [p.fromId, p.toId]),
  ]);

  const transferList = (transfers: Transfer[]) => (
    <ul className="flex flex-col divide-y">
      {transfers.map((t) => (
        <li key={`${t.fromId}-${t.toId}`} className="flex items-center gap-3 py-2">
          <span className="min-w-0 flex-1 break-words">
            {names.get(t.fromId)} <span className="text-muted-foreground">pays</span> {names.get(t.toId)}
          </span>
          <span className="font-medium tabular-nums">{formatCents(t.amountCents)}</span>
          <PaymentDialog
            groupId={groupId}
            members={members}
            suggestion={t}
            trigger={
              <Button
                variant="outline"
                size="sm"
                aria-label={`Record payment from ${names.get(t.fromId)} to ${names.get(t.toId)}`}
              />
            }
          >
            Record
          </PaymentDialog>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <div className="flex flex-col gap-3">
        <Link
          href="/"
          className="flex w-fit items-center gap-1.5 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          All groups
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">{group.name}</h1>
          <NameDialog
            title="Rename group"
            label="Group name"
            submitLabel="Save"
            initialName={group.name}
            action={(name) => data.renameGroup(groupId, name)}
            trigger={<Button variant="ghost" size="icon-sm" aria-label="Rename group" />}
          >
            <PencilIcon />
          </NameDialog>
          <DeleteDialog
            title={`Delete ${group.name}?`}
            description="This permanently deletes the group with all its people, expenses and payments."
            action={() => data.deleteGroup(groupId)}
            trigger={<Button variant="ghost" size="icon-sm" aria-label="Delete group" />}
          >
            <Trash2Icon />
          </DeleteDialog>
        </div>
      </div>

      {members.length > 0 && (
        <div className="grid items-start gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Balances</h2>
              </CardTitle>
              <CardDescription>Where each person stands overall.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col divide-y">
                {nets.map(({ memberId, cents }) => (
                  <li key={memberId} className="flex items-center gap-3 py-2">
                    <span className="min-w-0 flex-1 truncate">{names.get(memberId)}</span>
                    {cents === 0 ? (
                      <span className="text-muted-foreground">even</span>
                    ) : (
                      <>
                        <span className="text-muted-foreground">{cents > 0 ? "is owed" : "owes"}</span>
                        <span className={`font-medium tabular-nums ${cents > 0 ? "text-positive" : ""}`}>
                          {formatCents(Math.abs(cents))}
                        </span>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Settle up</h2>
              </CardTitle>
              <CardDescription>
                {settled ? "Everyone is even. Nothing to pay." : "Payments that bring everyone back to even."}
              </CardDescription>
            </CardHeader>
            {!settled && (
              <CardContent>
                <Tabs defaultValue="simplified">
                  <TabsList className="w-full">
                    <TabsTrigger value="simplified">Fewer payments</TabsTrigger>
                    <TabsTrigger value="direct">Who owes whom</TabsTrigger>
                  </TabsList>
                  <TabsContent value="simplified">{transferList(simplifiedPayments(nets))}</TabsContent>
                  <TabsContent value="direct">
                    {transferList(directDebts(ids, expenses, payments))}
                  </TabsContent>
                </Tabs>
              </CardContent>
            )}
          </Card>
        </div>
      )}

      {members.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Expenses</h2>
            </CardTitle>
            <CardAction>
              <ExpenseDialog groupId={groupId} members={members} trigger={<Button />}>
                <PlusIcon data-icon="inline-start" />
                Add expense
              </ExpenseDialog>
            </CardAction>
          </CardHeader>
          <CardContent>
            {expenses.length === 0 ? (
              <NoRows icon={<ReceiptIcon />} title="No expenses yet">
                Add the first thing someone paid for. It splits equally unless you change it.
              </NoRows>
            ) : (
              <ul className="flex flex-col divide-y">
                {expenses.map((expense) => (
                  <li key={expense.id} className="flex items-center gap-1 py-2">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="font-medium break-words">{expense.description}</span>
                      <span className="break-words text-muted-foreground">
                        {formatDate(expense.date)} · {names.get(expense.payerId)} paid ·{" "}
                        {SPLIT_LABELS[expense.splitType]}
                      </span>
                      <span className="break-words text-muted-foreground tabular-nums">
                        {expense.splits
                          .map((s) => `${names.get(s.memberId)} ${formatCents(s.amountCents)}`)
                          .join(", ")}
                      </span>
                    </div>
                    <span className="px-2 font-medium tabular-nums">{formatCents(expense.amountCents)}</span>
                    <ExpenseDialog
                      groupId={groupId}
                      members={members}
                      expense={expense}
                      trigger={<Button variant="ghost" size="icon-sm" aria-label={`Edit ${expense.description}`} />}
                    >
                      <PencilIcon />
                    </ExpenseDialog>
                    <DeleteDialog
                      title={`Delete ${expense.description}?`}
                      description="Everyone's balance will be worked out again without it."
                      action={() => data.deleteExpense(groupId, expense.id)}
                      trigger={<Button variant="ghost" size="icon-sm" aria-label={`Delete ${expense.description}`} />}
                    >
                      <Trash2Icon />
                    </DeleteDialog>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {members.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Payments</h2>
            </CardTitle>
            <CardAction>
              <PaymentDialog groupId={groupId} members={members} trigger={<Button variant="outline" />}>
                <PlusIcon data-icon="inline-start" />
                Record payment
              </PaymentDialog>
            </CardAction>
          </CardHeader>
          <CardContent>
            {payments.length === 0 ? (
              <NoRows icon={<HandCoinsIcon />} title="No payments yet">
                When someone pays another person back, record it here to update the balances.
              </NoRows>
            ) : (
              <ul className="flex flex-col divide-y">
                {payments.map((payment) => {
                  const label = `payment from ${names.get(payment.fromId)} to ${names.get(payment.toId)}`;
                  return (
                    <li key={payment.id} className="flex items-center gap-1 py-2">
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="font-medium break-words">
                          {names.get(payment.fromId)} paid {names.get(payment.toId)}
                        </span>
                        <span className="text-muted-foreground">{formatDate(payment.date)}</span>
                      </div>
                      <span className="px-2 font-medium tabular-nums">{formatCents(payment.amountCents)}</span>
                      <PaymentDialog
                        groupId={groupId}
                        members={members}
                        payment={payment}
                        trigger={<Button variant="ghost" size="icon-sm" aria-label={`Edit ${label}`} />}
                      >
                        <PencilIcon />
                      </PaymentDialog>
                      <DeleteDialog
                        title="Delete this payment?"
                        description={`The ${formatCents(payment.amountCents)} ${label} will count as unpaid again.`}
                        action={() => data.deletePayment(groupId, payment.id)}
                        trigger={<Button variant="ghost" size="icon-sm" aria-label={`Delete ${label}`} />}
                      >
                        <Trash2Icon />
                      </DeleteDialog>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <MembersCard groupId={groupId} members={members.map((m) => ({ ...m, inUse: inUse.has(m.id) }))} />
    </>
  );
}

function NoRows({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon}</EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
