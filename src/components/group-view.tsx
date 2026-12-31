"use client";

import { ArrowLeftIcon, ChevronRightIcon, HandCoinsIcon, PencilIcon, PlusIcon, ReceiptIcon, RefreshCwIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { DeleteDialog } from "@/components/delete-dialog";
import { ExpenseDialog } from "@/components/expense-dialog";
import { AskYou } from "@/components/ask-you";
import { MemberName, MembersCard } from "@/components/members-card";
import { NameDialog } from "@/components/name-dialog";
import { notify } from "@/components/notice";
import { PaymentDialog } from "@/components/payment-dialog";
import { ShareCard } from "@/components/share-card";
import { SheetAlerts } from "@/components/sheet-alerts";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TourOffer, useTourPlace } from "@/components/tour";
import { useGroup } from "@/components/use-group";
import { useYou } from "@/components/use-you";
import { directDebts, netBalances, simplifiedPayments, type Transfer } from "@/lib/balances";
import { dateParts, formatDate, today } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { deleteGroup, type Expense, type Payment, renameGroup } from "@/lib/store";
import { tourTarget } from "@/lib/tour";
import { cn } from "@/lib/utils";
import { heldNote, object, pays, type People, subject, yourBalance } from "@/lib/you";

/** Long lists start short, so that People and Share stay within reach. */
const FIRST_ROWS = 10;

export function GroupView() {
  const router = useRouter();
  const { group, change, refresh, refreshing } = useGroup();
  const [showAll, setShowAll] = useState(false);
  const { id: groupId, canEdit, members, expenses, payments } = group;
  const ids = members.map((m) => m.id);
  const { you, ask, people } = useYou();
  const nets = netBalances(ids, expenses, payments);
  const hasBadRows = (tab: string) => group.badRows.some((bad) => bad.tab === tab);
  const isNew = expenses.length + payments.length + group.badRows.length === 0;
  useTourPlace({ page: "group", canEdit, empty: isNew });
  const yours = nets.find((n) => n.memberId === you);
  const settled = nets.every((n) => n.cents === 0);
  const holds = heldNote(expenses);

  const transferList = (transfers: Transfer[]) => (
    <ul className="flex flex-col divide-y">
      {transfers.map((t, i) => (
        <li key={`${t.fromId}-${t.toId}`} className="flex items-center gap-3 py-2">
          <span className="min-w-0 flex-1 break-words">
            {subject(people, t.fromId)} <span className="text-muted-foreground">{pays(people, t.fromId)}</span>{" "}
            {object(people, t.toId)}
          </span>
          <span className="font-medium tabular-nums">{formatCents(t.amountCents)}</span>
          {canEdit && (
            <PaymentDialog
              suggestion={t}
              trigger={
                <Button
                  variant="outline"
                  size="sm"
                  {...(i === 0 && tourTarget("record"))}
                  aria-label={`Record payment from ${object(people, t.fromId)} to ${object(people, t.toId)}`}
                />
              }
            >
              Record
            </PaymentDialog>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <div className="flex flex-col gap-3">
        <Link
          href="/"
          className="flex w-fit items-center gap-1.5 rounded-md pointer-coarse:-my-3 pointer-coarse:min-h-11 text-sm text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          All groups
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 id="group-name" tabIndex={-1} className="min-w-0 outline-none text-2xl font-semibold tracking-tight break-words">{group.name}</h1>
          {canEdit && (
            <NameDialog
              title="Rename group"
              label="Group name"
              submitLabel="Save"
              savedNotice="Group renamed"
              initialName={group.name}
              action={(name) => change(() => renameGroup(groupId, name))}
              trigger={<Button variant="ghost" size="icon-sm" aria-label="Rename group" />}
            >
              <PencilIcon />
            </NameDialog>
          )}
          {group.canDelete && (
            <DeleteDialog
              title={`Delete ${group.name}?`}
              description="This moves the group's Google Sheet to your Drive trash, for everyone in the group. You can restore it from there for 30 days."
              action={async () => {
                await deleteGroup(groupId);
                router.push("/");
                notify("Group moved to your Drive trash");
              }}
              trigger={<Button variant="ghost" size="icon-sm" aria-label="Delete group" />}
            >
              <Trash2Icon />
            </DeleteDialog>
          )}
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            disabled={refreshing}
            onClick={() => void refresh()}
          >
            {refreshing ? <Spinner /> : <RefreshCwIcon />}
            <span className="max-sm:sr-only">Refresh</span>
          </Button>
        </div>
        {yours && !isNew && (
          <div className="flex flex-col gap-0.5">
            <p className="text-lg font-medium tabular-nums">{yourBalance(yours.cents)}</p>
            {holds && <p className="text-sm text-muted-foreground">{holds}</p>}
          </div>
        )}
      </div>

      <SheetAlerts />
      <TourOffer page="group" />

      {/* A new group is about its people. Staying first while they are added keeps the field in place. */}
      {isNew && <MembersCard />}
      {ask && <AskYou />}

      {members.length > 0 && (
        <div className="grid items-start gap-6 md:grid-cols-2">
          <Card {...tourTarget("balances")}>
            <CardHeader>
              <CardTitle>
                <h2>Balances</h2>
              </CardTitle>
              <CardDescription>Where each person stands overall.</CardDescription>
              {holds && <p className="font-medium">{holds}</p>}
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col divide-y">
                {nets.map(({ memberId, cents }) => (
                  <li key={memberId} className="flex items-center gap-3 py-2">
                    <MemberName id={memberId} people={people} />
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
                {settled
                  ? `Everyone is even${holds ? ", apart from what is on hold." : ". Nothing to pay."}`
                  : `Payments that bring everyone back to even${holds ? ", not counting what is on hold" : ""}.`}
              </CardDescription>
            </CardHeader>
            {!settled && (
              <CardContent>
                <Tabs defaultValue="simplified" {...tourTarget("settle")}>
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
              <h2 id="expenses" tabIndex={-1} className="outline-none">
                Expenses
              </h2>
            </CardTitle>
            {canEdit && (
              <CardAction className="max-md:hidden">
                <ExpenseDialog trigger={<Button {...tourTarget("add-expense")} />}>
                  <PlusIcon data-icon="inline-start" />
                  Add expense
                </ExpenseDialog>
              </CardAction>
            )}
          </CardHeader>
          <CardContent>
            {expenses.length === 0 && hasBadRows("Expenses") ? (
              <p className="text-muted-foreground">The only expenses here have problems. See above.</p>
            ) : expenses.length === 0 ? (
              <NoRows icon={<ReceiptIcon />} title="No expenses yet">
                {canEdit
                  ? "Add the first thing someone paid for. It splits equally unless you change it."
                  : "Expenses appear here once someone adds them."}
              </NoRows>
            ) : (
              <>
                <ul className="flex flex-col divide-y">
                  {(showAll ? expenses : expenses.slice(0, FIRST_ROWS)).map((expense, i) => (
                    <li key={expense.id}>
                      <ExpenseDialog
                        expense={expense}
                        trigger={<button type="button" className={ROW} {...(i === 0 && tourTarget("first-expense"))} />}
                      >
                        <ExpenseRow expense={expense} people={people} />
                      </ExpenseDialog>
                    </li>
                  ))}
                </ul>
                {!showAll && expenses.length > FIRST_ROWS && (
                  <Button variant="outline" className="mt-2 w-full" onClick={() => setShowAll(true)}>
                    Show all {expenses.length} expenses
                  </Button>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {members.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 id="payments" tabIndex={-1} className="outline-none">
                Payments
              </h2>
            </CardTitle>
            {canEdit && (
              <CardAction>
                <PaymentDialog trigger={<Button variant="outline" {...tourTarget("record-payment")} />}>
                  <PlusIcon data-icon="inline-start" />
                  Record payment
                </PaymentDialog>
              </CardAction>
            )}
          </CardHeader>
          <CardContent>
            {payments.length === 0 && hasBadRows("Payments") ? (
              <p className="text-muted-foreground">The only payments here have problems. See above.</p>
            ) : payments.length === 0 ? (
              <NoRows icon={<HandCoinsIcon />} title="No payments yet">
                {canEdit
                  ? "When someone pays another person back, record it here to update the balances."
                  : "Payments appear here once someone records them."}
              </NoRows>
            ) : (
              <ul className="flex flex-col divide-y">
                {payments.map((payment) => (
                  <li key={payment.id}>
                    {canEdit ? (
                      <PaymentDialog payment={payment} trigger={<button type="button" className={ROW} />}>
                        <PaymentRow payment={payment} people={people} />
                        <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      </PaymentDialog>
                    ) : (
                      <div className="flex items-center gap-3 py-2.5">
                        <PaymentRow payment={payment} people={people} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {!isNew && <MembersCard />}
      <ShareCard />

      {canEdit && members.length > 0 && (
        <div className="sticky bottom-0 z-10 -mx-4 -mb-8 border-t bg-background px-4 py-3 md:hidden">
          <ExpenseDialog trigger={<Button className="w-full" {...tourTarget("add-expense")} />}>
            <PlusIcon data-icon="inline-start" />
            Add expense
          </ExpenseDialog>
        </div>
      )}
    </>
  );
}

const ROW =
  "-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2.5 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring";

/** Scanned down the left side. Written after the text, so that is what a screen reader starts with. */
function DateBlock({ date }: { date: string }) {
  const { month, day, year } = dateParts(date, today());
  return (
    <span className="order-first w-15 shrink-0 text-center">
      <span className="sr-only">{formatDate(date)}</span>
      <span aria-hidden="true" className="flex flex-col whitespace-nowrap">
        <span className="text-xs font-medium text-muted-foreground">{year ? `${month} ${year}` : month}</span>
        <span className="text-xl leading-6 font-semibold tabular-nums">{day}</span>
      </span>
    </span>
  );
}

function PaymentRow({ payment, people }: { payment: Payment; people: People }) {
  return (
    <>
      <span className="min-w-0 flex-1 font-medium break-words">
        {subject(people, payment.fromId)} paid {object(people, payment.toId)}
      </span>
      <DateBlock date={payment.date} />
      <span className="font-medium tabular-nums">{formatCents(payment.amountCents)}</span>
    </>
  );
}

/** Two lines at every width. Opening it shows the full text and everyone's share. */
function ExpenseRow({ expense, people }: { expense: Expense; people: People }) {
  return (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className="truncate font-medium">{expense.description}</span>{" "}
          {expense.onHold && (
            <span className="shrink-0 rounded-md border bg-muted px-1.5 text-xs font-medium">On hold</span>
          )}
        </span>
        <span className="flex text-muted-foreground">
          <span className="truncate">{subject(people, expense.payerId)}</span>
          <span className="whitespace-pre"> paid</span>
        </span>
      </span>
      <DateBlock date={expense.date} />
      <span className={cn("font-medium tabular-nums", expense.onHold && "text-muted-foreground")}>
        {formatCents(expense.amountCents)}
      </span>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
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
