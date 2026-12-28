"use client";

import { type ReactElement, type ReactNode, useState } from "react";
import { AmountInput, FormError, LabelledField, MemberSelect, SubmitButton } from "@/components/form-parts";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useGroup } from "@/components/use-group";
import { useSubmit } from "@/components/use-submit";
import type { Transfer } from "@/lib/balances";
import { today } from "@/lib/dates";
import { hundredthsToText } from "@/lib/money";
import { newRow, type Payment, type RowRef, savePayment } from "@/lib/store";
import { validatePayment } from "@/lib/validation";

type Props = {
  /** The payment being edited. */
  payment?: Payment;
  /** Prefills a new payment. */
  suggestion?: Transfer;
};

export function PaymentDialog({
  trigger,
  children,
  ...form
}: Props & { trigger: ReactElement; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{form.payment ? "Edit payment" : "Record a payment"}</DialogTitle>
          <DialogDescription>
            Log money that has already changed hands. Even Up doesn&apos;t move any money.
          </DialogDescription>
        </DialogHeader>
        <PaymentForm {...form} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function PaymentForm({ payment, suggestion, onSaved }: Props & { onSaved: () => void }) {
  const { group, change } = useGroup();
  const { members } = group;
  const start = payment ?? suggestion;
  const [form, setForm] = useState(() => ({
    fromId: start?.fromId ?? members[0].id,
    toId: start?.toId ?? members[1].id,
    amount: start ? hundredthsToText(start.amountCents) : "",
    date: payment?.date ?? today(),
  }));
  // Kept from when the form opened: trying again must save the same row, and a refresh in the
  // meantime must not hide someone else's change.
  const [row] = useState<RowRef>(() => payment ?? newRow());
  const { errors, setErrors, pending, submit, formRef } = useSubmit();
  // Errors describe the last attempt, so any change clears them.
  const update = (change: Partial<typeof form>) => {
    setForm({ ...form, ...change });
    setErrors({});
  };

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const checked = validatePayment(form, members.map((m) => m.id));
        if (!checked.ok) return setErrors(checked.errors);
        submit(() => change(() => savePayment(group.id, form, row)), onSaved);
      }}
      className="flex flex-col gap-4"
    >
      <FieldGroup>
        <LabelledField id="from" label="Who paid" error={errors.fromId}>
          {(control) => (
            <MemberSelect {...control} members={members} value={form.fromId} onChange={(fromId) => update({ fromId })} />
          )}
        </LabelledField>
        <LabelledField id="to" label="Who received it" error={errors.toId}>
          {(control) => (
            <MemberSelect {...control} members={members} value={form.toId} onChange={(toId) => update({ toId })} />
          )}
        </LabelledField>
        <LabelledField id="amount" label="Amount" error={errors.amount}>
          {(control) => (
            <AmountInput {...control} value={form.amount} onChange={(amount) => update({ amount })} />
          )}
        </LabelledField>
        <LabelledField id="date" label="Date" error={errors.date}>
          {(control) => (
            <Input {...control} type="date" value={form.date} onChange={(e) => update({ date: e.target.value })} />
          )}
        </LabelledField>
        <FormError errors={errors} />
      </FieldGroup>
      <DialogFooter>
        <SubmitButton pending={pending}>{payment ? "Save changes" : "Record payment"}</SubmitButton>
      </DialogFooter>
    </form>
  );
}
