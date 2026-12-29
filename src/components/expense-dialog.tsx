"use client";

import { type ReactElement, type ReactNode, useState } from "react";
import { DeleteDialog } from "@/components/delete-dialog";
import { DialogForm, FormDialog, useFormDialog } from "@/components/form-dialog";
import { AmountInput, FormError, LabelledField, MemberSelect, SubmitButton } from "@/components/form-parts";
import { notify } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useGroup } from "@/components/use-group";
import { useSubmit } from "@/components/use-submit";
import { today } from "@/lib/dates";
import { recall, remember } from "@/lib/device";
import { formatCents, hundredthsToText } from "@/lib/money";
import { type Person, remaining, shareRest, startSplit } from "@/lib/split-entry";
import { deleteExpense, type Expense, type Member, newRow, type RowRef, saveExpense } from "@/lib/store";
import { type SplitType, validateExpense } from "@/lib/validation";

type Props = {
  /** The expense being edited. */
  expense?: Expense;
};

const SPLITS: { type: SplitType; label: string; unit?: string; hint: string }[] = [
  { type: "equal", label: "Equally", hint: "Everyone ticked pays the same." },
  { type: "exact", label: "Amounts", unit: "$", hint: "Type what someone owes. The rest is shared by the others." },
  { type: "percent", label: "Percent", unit: "%", hint: "Type someone's part of 100%. The rest is shared by the others." },
  { type: "shares", label: "Shares", unit: "×", hint: "2 shares pay twice as much as 1." },
];

export function ExpenseDialog({
  trigger,
  children,
  ...form
}: Props & { trigger: ReactElement; children: ReactNode }) {
  const { canEdit } = useGroup().group;
  return (
    <FormDialog
      title={!canEdit ? "Expense" : form.expense ? "Edit expense" : "Add an expense"}
      trigger={trigger}
      focusId={form.expense ? undefined : "amount"}
      form={<ExpenseForm {...form} />}
    >
      {children}
    </FormDialog>
  );
}

function initialPeople(members: Member[], expense?: Expense): Person[] {
  return members.map(({ id, name }) => {
    const split = expense?.splits.find((s) => s.memberId === id);
    let value = "";
    if (split?.value != null) {
      value = expense?.splitType === "shares" ? String(split.value) : hundredthsToText(split.value);
    }
    return { memberId: id, name, included: !expense || split !== undefined, value, typed: value !== "" };
  });
}

/** Whoever paid last on this device is usually its owner, so start with them. */
function usualPayer(groupId: string, members: Member[]): string {
  const last = recall(`payer:${groupId}`);
  return members.some((m) => m.id === last) ? last! : members[0].id;
}

function ExpenseForm({ expense }: Props) {
  const { group, change } = useGroup();
  const { close, markEdited } = useFormDialog();
  const { members } = group;
  const [fields, setFields] = useState(() => ({
    description: expense?.description ?? "",
    amount: expense ? hundredthsToText(expense.amountCents) : "",
    date: expense?.date ?? today(),
    payerId: expense?.payerId ?? usualPayer(group.id, members),
  }));
  const [splitType, setSplitType] = useState<SplitType>(expense?.splitType ?? "equal");
  const [people, setPeople] = useState(() => initialPeople(members, expense));
  // Kept from when the form opened: trying again must save the same row, and a refresh in the
  // meantime must not hide someone else's change.
  const [row] = useState<RowRef>(() => expense ?? newRow());
  const { errors, setErrors, pending, submit, formRef } = useSubmit();

  // Errors describe the last attempt, so any change clears them.
  const update = (change: Partial<typeof fields>) => {
    setFields({ ...fields, ...change });
    setErrors({});
  };
  const updatePerson = (memberId: string, change: Partial<Person>) => {
    const next = people.map((p) => (p.memberId === memberId ? { ...p, ...change } : p));
    setPeople(shareRest(splitType, next, fields.amount));
    setErrors({});
    markEdited();
  };

  const split = SPLITS.find((s) => s.type === splitType)!;
  const included = people.filter((p) => p.included);
  const form = {
    ...fields,
    splitType,
    entries: included.map(({ memberId, value }) => ({ memberId, value })),
  };
  const preview = validateExpense({ ...form, description: "-" }, members.map((m) => m.id));
  const left = remaining(splitType, people, fields.amount);

  return (
    <DialogForm
      formRef={formRef}
      pending={pending}
      onSubmit={() => {
        const checked = validateExpense(form, members.map((m) => m.id));
        if (!checked.ok) return setErrors(checked.errors);
        submit(
          () => change(() => saveExpense(group.id, form, row)),
          () => {
            if (!expense) remember(`payer:${group.id}`, fields.payerId);
            notify(expense ? "Expense saved" : "Expense added");
            close();
          },
        );
      }}
      messages={
        <>
          {errors.split ? (
            <FieldError id="split-error">{errors.split}</FieldError>
          ) : (
            left && (
              <p
                aria-live="polite"
                className={left.done ? "text-muted-foreground" : "font-medium text-destructive tabular-nums"}
              >
                {left.text}
              </p>
            )
          )}
          <FormError errors={errors} />
        </>
      }
      actions={
        group.canEdit && (
          <>
            {expense && (
              <DeleteDialog
                title={`Delete ${expense.description}?`}
                description="Everyone's balance will be worked out again without it."
                action={() => change(() => deleteExpense(group.id, { id: row.id, version: row.version! }))}
                onDeleted={() => {
                  notify("Expense deleted");
                  close();
                  document.getElementById("expenses")?.focus(); // the row that had focus is gone
                }}
                trigger={<Button variant="destructive" disabled={pending} />}
              >
                Delete
              </DeleteDialog>
            )}
            <SubmitButton pending={pending}>{expense ? "Save changes" : "Add expense"}</SubmitButton>
          </>
        )
      }
    >
      <LabelledField id="amount" label="Amount" error={errors.amount}>
        {(control) => (
          <AmountInput
            {...control}
            value={fields.amount}
            onChange={(amount) => {
              update({ amount });
              setPeople(shareRest(splitType, people, amount));
            }}
          />
        )}
      </LabelledField>
      <LabelledField id="description" label="Description" error={errors.description}>
        {(control) => (
          <Input
            {...control}
            autoComplete="off"
            placeholder="Groceries"
            value={fields.description}
            onChange={(e) => update({ description: e.target.value })}
          />
        )}
      </LabelledField>
      <div className="grid grid-cols-2 items-start gap-4">
        <LabelledField id="payer" label="Paid by" error={errors.payerId}>
          {(control) => (
            <MemberSelect {...control} members={members} value={fields.payerId} onChange={(payerId) => update({ payerId })} />
          )}
        </LabelledField>
        <LabelledField id="date" label="Date" error={errors.date}>
          {(control) => (
            <Input {...control} type="date" value={fields.date} onChange={(e) => update({ date: e.target.value })} />
          )}
        </LabelledField>
      </div>

      <FieldSet aria-describedby={errors.split ? "split-error" : undefined}>
        <FieldLegend variant="label">Split</FieldLegend>
        <ToggleGroup
          aria-label="How to split"
          variant="outline"
          spacing={0}
          className="w-full"
          value={[splitType]}
          onValueChange={([next]) => {
            if (!next) return; // pressing the active option again
            setSplitType(next as SplitType);
            setPeople(startSplit(next as SplitType, people, fields.amount));
            setErrors({});
            markEdited();
          }}
        >
          {SPLITS.map((s) => (
            <ToggleGroupItem
              key={s.type}
              value={s.type}
              className="flex-1 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {s.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <FieldDescription>{split.hint}</FieldDescription>

        <ul className="flex flex-col gap-1.5 pointer-coarse:gap-1">
          {people.map((person) => {
            const { memberId, name } = person;
            const error = errors[`split.${memberId}`];
            const share = preview.ok
              ? preview.value.splits.find((s) => s.memberId === memberId)?.amountCents
              : undefined;
            return (
              <li key={memberId} className="flex flex-col gap-1">
                <div className="flex min-h-8 items-center gap-3 pointer-coarse:min-h-11">
                  <Checkbox
                    id={`include-${memberId}`}
                    checked={person.included}
                    onCheckedChange={(checked) =>
                      updatePerson(memberId, {
                        included: checked,
                        value: checked && splitType === "shares" ? "1" : "",
                        typed: false,
                      })
                    }
                  />
                  <FieldLabel htmlFor={`include-${memberId}`} className="min-w-0 flex-1 self-stretch">
                    <span className="self-center truncate">{name}</span>
                  </FieldLabel>
                  {person.included && splitType !== "exact" && share !== undefined && (
                    <span className="text-muted-foreground tabular-nums">{formatCents(share)}</span>
                  )}
                  {person.included && splitType !== "equal" && (
                    <InputGroup className="w-28">
                      <InputGroupAddon align={splitType === "exact" ? "inline-start" : "inline-end"}>
                        {split.unit}
                      </InputGroupAddon>
                      <InputGroupInput
                        aria-label={`${split.label} for ${name}`}
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? `split-${memberId}-error` : undefined}
                        inputMode={splitType === "shares" ? "numeric" : "decimal"}
                        autoComplete="off"
                        value={person.value}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => updatePerson(memberId, { value: e.target.value, typed: true })}
                      />
                    </InputGroup>
                  )}
                </div>
                {error && <FieldError id={`split-${memberId}-error`}>{error}</FieldError>}
              </li>
            );
          })}
        </ul>
      </FieldSet>
    </DialogForm>
  );
}
