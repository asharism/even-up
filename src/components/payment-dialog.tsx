"use client";

import { type ReactElement, type ReactNode, useState } from "react";
import { DeleteDialog } from "@/components/delete-dialog";
import { DialogForm, FormDialog, useFormDialog } from "@/components/form-dialog";
import { AmountInput, FormError, LabelledField, MemberSelect, SubmitButton } from "@/components/form-parts";
import { notify } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useGroup } from "@/components/use-group";
import { useSubmit } from "@/components/use-submit";
import { useYou } from "@/components/use-you";
import { netBalances, type Transfer } from "@/lib/balances";
import { today } from "@/lib/dates";
import { formatCents, hundredthsToText } from "@/lib/money";
import { deletePayment, newRow, type Payment, type RowRef, savePayment } from "@/lib/store";
import { validatePayment } from "@/lib/validation";
import { defaultPayment, object } from "@/lib/you";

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
  const { canEdit } = useGroup().group;
  return (
    <FormDialog
      title={!canEdit ? "Payment" : form.payment ? "Edit payment" : "Record a payment"}
      description="Log money that has already changed hands. Even Up doesn't move any money."
      trigger={trigger}
      form={<PaymentForm {...form} />}
    >
      {children}
    </FormDialog>
  );
}

function PaymentForm({ payment, suggestion }: Props) {
  const { group, change } = useGroup();
  const { close } = useFormDialog();
  const { members } = group;
  const { you, people } = useYou();
  const start = payment ?? suggestion;
  const [who] = useState(
    () => start ?? defaultPayment(netBalances(members.map((m) => m.id), group.expenses, group.payments), you),
  );
  const [form, setForm] = useState(() => ({
    fromId: who.fromId,
    toId: who.toId,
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
    <DialogForm
      formRef={formRef}
      pending={pending}
      onSubmit={() => {
        const checked = validatePayment(form, members.map((m) => m.id));
        if (!checked.ok) return setErrors(checked.errors);
        submit(
          () => change(() => savePayment(group.id, form, row)),
          () => {
            notify(payment ? "Payment saved" : "Payment recorded");
            close();
          },
        );
      }}
      messages={<FormError errors={errors} />}
      actions={
        group.canEdit && (
          <>
            {payment && (
              <DeleteDialog
                title="Delete this payment?"
                description={`The ${formatCents(payment.amountCents)} payment from ${object(people, payment.fromId)} to ${object(people, payment.toId)} will count as unpaid again.`}
                action={() => change(() => deletePayment(group.id, { id: row.id, version: row.version! }))}
                onDeleted={() => {
                  notify("Payment deleted");
                  close();
                  document.getElementById("payments")?.focus(); // the row that had focus is gone
                }}
                trigger={<Button variant="destructive" disabled={pending} />}
              >
                Delete
              </DeleteDialog>
            )}
            <SubmitButton pending={pending}>{payment ? "Save changes" : "Record payment"}</SubmitButton>
          </>
        )
      }
    >
      <LabelledField id="from" label="Who paid" error={errors.fromId}>
        {(control) => (
          <MemberSelect {...control} members={members} you={you} value={form.fromId} onChange={(fromId) => update({ fromId })} />
        )}
      </LabelledField>
      <LabelledField id="to" label="Who received it" error={errors.toId}>
        {(control) => (
          <MemberSelect {...control} members={members} you={you} value={form.toId} onChange={(toId) => update({ toId })} />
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
    </DialogForm>
  );
}
