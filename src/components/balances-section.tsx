"use client";

import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { MemberName } from "@/components/members-card";
import { PaymentDialog } from "@/components/payment-dialog";
import { DateBlock, listRowClass, SectionHeading } from "@/components/section-heading";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useGroup } from "@/components/use-group";
import { useYou } from "@/components/use-you";
import { directDebts, simplifiedPayments, type Net, type Transfer } from "@/lib/balances";
import { formatCents } from "@/lib/money";
import type { Payment } from "@/lib/store";
import { tourTarget } from "@/lib/tour";
import { cn } from "@/lib/utils";
import { heldNote, object, pays, type People, subject } from "@/lib/you";

export function BalancesSection({ nets }: { nets: Net[] }) {
  const { group } = useGroup();
  const { canEdit, members, expenses, payments } = group;
  const holds = heldNote(expenses);
  const { people } = useYou();
  const ids = members.map((m) => m.id);
  const settled = nets.every((n) => n.cents === 0);
  const maxCents = Math.max(...nets.map((n) => Math.abs(n.cents)), 1);

  const transferList = (transfers: Transfer[]) => (
    <ul className="flex flex-col divide-y">
      {transfers.map((t) => (
        <li key={`${t.fromId}-${t.toId}`} className="flex items-center gap-3 py-2">
          <span className="min-w-0 flex-1 break-words">
            <span className="block text-[0.9375rem] font-medium">{subject(people, t.fromId)}</span>{" "}
            <span className="block text-sm text-muted-foreground">
              {pays(people, t.fromId)} <span className="text-foreground">{object(people, t.toId)}</span>
            </span>
          </span>
          <span className="text-[0.9375rem] font-medium tabular-nums">{formatCents(t.amountCents)}</span>
          {canEdit && (
            <PaymentDialog
              suggestion={t}
              trigger={
                <Button
                  {...tourTarget("record")}
                  variant="outline"
                  size="sm"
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
      <section {...tourTarget("balances")}>
        <SectionHeading id="balances" title="Balances" />
        <ul className="flex flex-col gap-3 pt-3">
          {nets.map(({ memberId, cents }) => (
            <li key={memberId} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-3 text-[0.9375rem]">
                <MemberName id={memberId} people={people} />
                {cents === 0 ? (
                  <span className="ml-auto text-sm text-muted-foreground">even</span>
                ) : (
                  <>
                    <span className="text-sm text-muted-foreground">{cents > 0 ? "is owed" : "owes"}</span>
                    <span className={`ml-auto font-medium tabular-nums ${cents > 0 ? "text-positive" : ""}`}>
                      {formatCents(Math.abs(cents))}
                    </span>
                  </>
                )}
              </div>
              <div className="relative h-1 rounded-full bg-muted" aria-hidden="true">
                <div className="absolute top-1/2 left-1/2 h-2.5 w-px -translate-x-1/2 -translate-y-1/2 bg-foreground/30" />
                {cents !== 0 && (
                  <div
                    className={cn(
                      "absolute top-0 h-full rounded-full",
                      cents > 0 ? "left-1/2 bg-positive" : "right-1/2 bg-foreground/45",
                    )}
                    style={{ width: `${(Math.abs(cents) / maxCents) * 50}%` }}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <SectionHeading title="Settle up" />
        <p className="pt-3 text-sm text-muted-foreground">
          {settled
            ? `Everyone is even${holds ? ", apart from what is on hold." : ". Nothing to pay."}`
            : `Payments that bring everyone back to even${holds ? ", not counting what is on hold" : ""}.`}
        </p>
        {!settled && (
          <Tabs {...tourTarget("settle")} defaultValue="simplified" className="pt-3">
            <TabsList className="w-full">
              <TabsTrigger value="simplified">Fewer payments</TabsTrigger>
              <TabsTrigger value="direct">Who owes whom</TabsTrigger>
            </TabsList>
            <TabsContent value="simplified">{transferList(simplifiedPayments(nets))}</TabsContent>
            <TabsContent value="direct">{transferList(directDebts(ids, expenses, payments))}</TabsContent>
          </Tabs>
        )}
      </section>
    </>
  );
}

export function PaymentsSection() {
  const { group } = useGroup();
  const { canEdit, members, payments, badRows } = group;
  const { people } = useYou();
  const hasBadRows = badRows.some((bad) => bad.tab === "Payments");
  const [expanded, setExpanded] = useState(false);
  if (members.length <= 1) return null;

  const visible = expanded ? payments : payments.slice(0, 3);
  const showMore =
    !expanded && (payments.length > 3 || (payments.length > 0 && payments.length <= 3));

  return (
    <section>
      <SectionHeading
        id="payments"
        title="Payments"
        action={
          canEdit ? (
            <PaymentDialog trigger={<Button {...tourTarget("record-payment")} variant="outline" size="sm" />}>
              Record payment
            </PaymentDialog>
          ) : undefined
        }
      />
      <div className="pt-3">
        {payments.length === 0 && hasBadRows ? (
          <p className="text-sm text-muted-foreground">The only payments here have problems. See above.</p>
        ) : payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {canEdit
              ? "When someone pays another person back, record it here to update the balances."
              : "Payments appear here once someone records them."}
          </p>
        ) : (
          <>
            <ul className={cn("flex flex-col divide-y", !expanded && "max-md:hidden")}>
              {visible.map((payment) => (
                <li key={payment.id}>
                  {canEdit ? (
                    <PaymentDialog payment={payment} trigger={<button type="button" className={listRowClass} />}>
                      <PaymentRow payment={payment} people={people} />
                      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </PaymentDialog>
                  ) : (
                    <div className="flex items-center gap-3 py-2">
                      <PaymentRow payment={payment} people={people} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {showMore && (
              <Button
                variant="ghost"
                className={cn("mt-2 w-full", payments.length <= 3 && "md:hidden")}
                onClick={() => setExpanded(true)}
              >
                {payments.length === 1 ? "Show 1 payment" : `Show all ${payments.length} payments`}
              </Button>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function PaymentRow({ payment, people }: { payment: Payment; people: People }) {
  return (
    <>
      <span className="min-w-0 flex-1 break-words">
        <span className="block text-[0.9375rem] font-medium">{subject(people, payment.fromId)}</span>{" "}
        <span className="block text-sm text-muted-foreground">
          paid <span className="text-foreground">{object(people, payment.toId)}</span>
        </span>
      </span>
      <DateBlock date={payment.date} label="month" />
      <span className="text-[0.9375rem] font-medium tabular-nums">{formatCents(payment.amountCents)}</span>
    </>
  );
}

export { listRowClass };
