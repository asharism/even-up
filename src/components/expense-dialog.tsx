"use client";

import { type ReactElement, type ReactNode, useState } from "react";
import { AmountInput, FormError, LabelledField, MemberSelect, SubmitButton } from "@/components/form-parts";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useGroup } from "@/components/use-group";
import { useSubmit } from "@/components/use-submit";
import { today } from "@/lib/dates";
import { allocate, formatCents, hundredthsToText, parseCents, parseHundredths } from "@/lib/money";
import { type Expense, type Member, newRow, type RowRef, saveExpense } from "@/lib/store";
import { type SplitType, validateExpense } from "@/lib/validation";

type Props = {
  /** The expense being edited. */
  expense?: Expense;
};

type Person = { memberId: string; name: string; included: boolean; value: string };

const SPLITS: { type: SplitType; label: string; unit?: string; hint: string }[] = [
  { type: "equal", label: "Equally", hint: "Everyone ticked pays the same." },
  { type: "exact", label: "Amounts", unit: "$", hint: "Enter what each person owes." },
  { type: "percent", label: "Percent", unit: "%", hint: "Enter each person's part of 100%." },
  { type: "shares", label: "Shares", unit: "×", hint: "Someone with 2 shares pays twice as much as someone with 1." },
];

export function ExpenseDialog({
  trigger,
  children,
  ...form
}: Props & { trigger: ReactElement; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{form.expense ? "Edit expense" : "Add an expense"}</DialogTitle>
        </DialogHeader>
        <ExpenseForm {...form} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function initialPeople(members: Member[], expense?: Expense): Person[] {
  return members.map(({ id, name }) => {
    const split = expense?.splits.find((s) => s.memberId === id);
    let value = "";
    if (split?.value != null) {
      value = expense?.splitType === "shares" ? String(split.value) : hundredthsToText(split.value);
    }
    return { memberId: id, name, included: !expense || split !== undefined, value };
  });
}

/** Starts a custom split from the equal one, so the user only adjusts what differs. */
function startingValues(type: SplitType, people: Person[], amount: string): Person[] {
  const included = people.filter((p) => p.included);
  const total = type === "exact" ? parseCents(amount) : 100_00;
  const parts = total ? allocate(total, included.map(() => 1)) : [];
  return people.map((p) => {
    const part = parts[included.indexOf(p)];
    if (type === "equal" || !p.included) return { ...p, value: "" };
    if (type === "shares") return { ...p, value: "1" };
    return { ...p, value: part === undefined ? "" : hundredthsToText(part) };
  });
}

function remainingText(type: SplitType, amount: string, values: string[]): string | null {
  const parse = type === "exact" ? parseCents : parseHundredths;
  const total = type === "exact" ? parseCents(amount) : 100_00;
  if ((type !== "exact" && type !== "percent") || total === null) return null;
  const left = total - values.reduce((sum, v) => sum + (parse(v) ?? 0), 0);
  const text = type === "exact" ? formatCents(Math.abs(left)) : `${hundredthsToText(Math.abs(left))}%`;
  if (left === 0) return "Everything is assigned.";
  return left > 0 ? `${text} left to assign.` : `${text} too much.`;
}

function ExpenseForm({ expense, onSaved }: Props & { onSaved: () => void }) {
  const { group, change } = useGroup();
  const { members } = group;
  const [fields, setFields] = useState(() => ({
    description: expense?.description ?? "",
    amount: expense ? hundredthsToText(expense.amountCents) : "",
    date: expense?.date ?? today(),
    payerId: expense?.payerId ?? members[0].id,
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
    setPeople(people.map((p) => (p.memberId === memberId ? { ...p, ...change } : p)));
    setErrors({});
  };

  const split = SPLITS.find((s) => s.type === splitType)!;
  const included = people.filter((p) => p.included);
  const form = {
    ...fields,
    splitType,
    entries: included.map(({ memberId, value }) => ({ memberId, value })),
  };
  const preview = validateExpense({ ...form, description: "-" }, members.map((m) => m.id));
  const remaining = remainingText(splitType, fields.amount, included.map((p) => p.value));

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const checked = validateExpense(form, members.map((m) => m.id));
        if (!checked.ok) return setErrors(checked.errors);
        submit(() => change(() => saveExpense(group.id, form, row)), onSaved);
      }}
      className="flex flex-col gap-4"
    >
      <FieldGroup>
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
          <LabelledField id="amount" label="Amount" error={errors.amount}>
            {(control) => (
              <AmountInput {...control} value={fields.amount} onChange={(amount) => update({ amount })} />
            )}
          </LabelledField>
          <LabelledField id="date" label="Date" error={errors.date}>
            {(control) => (
              <Input {...control} type="date" value={fields.date} onChange={(e) => update({ date: e.target.value })} />
            )}
          </LabelledField>
        </div>
        <LabelledField id="payer" label="Paid by" error={errors.payerId}>
          {(control) => (
            <MemberSelect {...control} members={members} value={fields.payerId} onChange={(payerId) => update({ payerId })} />
          )}
        </LabelledField>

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
              setPeople(startingValues(next as SplitType, people, fields.amount));
              setErrors({});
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

          <ul className="flex flex-col gap-3">
            {people.map((person) => {
              const { memberId, name } = person;
              const error = errors[`split.${memberId}`];
              const share = preview.ok
                ? preview.value.splits.find((s) => s.memberId === memberId)?.amountCents
                : undefined;
              return (
                <li key={memberId} className="flex flex-col gap-1">
                  <div className="flex min-h-8 items-center gap-3">
                    <Checkbox
                      id={`include-${memberId}`}
                      checked={person.included}
                      onCheckedChange={(checked) =>
                        updatePerson(memberId, {
                          included: checked,
                          value: checked && splitType === "shares" ? "1" : "",
                        })
                      }
                    />
                    <FieldLabel htmlFor={`include-${memberId}`} className="min-w-0 flex-1">
                      <span className="truncate">{name}</span>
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
                          onChange={(e) => updatePerson(memberId, { value: e.target.value })}
                        />
                      </InputGroup>
                    )}
                  </div>
                  {error && <FieldError id={`split-${memberId}-error`}>{error}</FieldError>}
                </li>
              );
            })}
          </ul>
          {remaining && <FieldDescription aria-live="polite">{remaining}</FieldDescription>}
          {errors.split && <FieldError id="split-error">{errors.split}</FieldError>}
        </FieldSet>
        <FormError errors={errors} />
      </FieldGroup>
      <DialogFooter>
        <SubmitButton pending={pending}>{expense ? "Save changes" : "Add expense"}</SubmitButton>
      </DialogFooter>
    </form>
  );
}
