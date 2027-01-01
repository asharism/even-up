// Form rules. The form uses them for inline errors, and the store runs them again on the text the
// user typed, against the group as it is in the Sheet at that moment.
import { allocate, formatCents, hundredthsToText, parseCents, parseHundredths } from "./money";

export const SPLIT_TYPES = ["equal", "exact", "percent", "shares"] as const;
export type SplitType = (typeof SPLIT_TYPES)[number];

/** Messages keyed by field name; "form" is for errors that belong to no field. */
export type Errors = Record<string, string>;
export type Validated<T> = { ok: true; value: T } | { ok: false; errors: Errors };

export type ExpenseForm = {
  description: string;
  amount: string;
  date: string;
  payerId: string;
  splitType: SplitType;
  /** Only the members taking part. `value` is ignored for equal splits. */
  entries: { memberId: string; value: string }[];
};

/** `value` keeps what the user entered: cents, hundredths of a percent, or shares. */
export type Split = { memberId: string; amountCents: number; value: number | null };

export type ExpenseData = {
  description: string;
  amountCents: number;
  date: string;
  payerId: string;
  splitType: SplitType;
  splits: Split[];
};

export type PaymentForm = { fromId: string; toId: string; amount: string; date: string };
export type PaymentData = { fromId: string; toId: string; amountCents: number; date: string };

export const MAX_SHARES = 1000;

/** For groups and people. */
export const MAX_NAME = 60;

export function validateName(name: string, label: string): Validated<string> {
  const value = name.trim();
  if (!value) return { ok: false, errors: { name: `Enter a ${label} name.` } };
  if (value.length > MAX_NAME) return { ok: false, errors: { name: `Use ${MAX_NAME} characters or fewer.` } };
  return { ok: true, value };
}

export function isRealDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

function checkAmount(text: string, errors: Errors): number | null {
  const cents = parseCents(text);
  if (cents === null) errors.amount = "Enter a dollar amount, like 24.50.";
  else if (cents === 0) errors.amount = "Enter an amount above zero.";
  else return cents;
  return null;
}

function parseEntry(type: SplitType, text: string): number | string {
  if (type === "shares") {
    const shares = /^\d{1,4}$/.test(text.trim()) ? Number(text) : 0;
    return shares >= 1 && shares <= MAX_SHARES
      ? shares
      : `Enter a whole number from 1 to ${MAX_SHARES}.`;
  }
  const value = type === "exact" ? parseCents(text) : parseHundredths(text);
  if (value) return value;
  return type === "exact"
    ? "Enter an amount above zero, or untick this person."
    : "Enter a percentage above zero, or untick this person.";
}

/** `memberIds` must be in the group's member order: it decides who gets leftover cents. */
export function validateExpense(form: ExpenseForm, memberIds: string[]): Validated<ExpenseData> {
  const errors: Errors = {};
  const description = form.description.trim();
  if (!description) errors.description = "Enter a description.";
  else if (description.length > 120) errors.description = "Use 120 characters or fewer.";

  const amountCents = checkAmount(form.amount, errors);
  if (!isRealDate(form.date)) errors.date = "Enter a valid date.";
  if (!memberIds.includes(form.payerId)) errors.payerId = "Choose who paid.";

  const type = form.splitType;
  const texts = new Map(form.entries.map((e) => [e.memberId, e.value]));
  const participants = memberIds.filter((id) => texts.has(id));
  if (!SPLIT_TYPES.includes(type)) {
    errors.split = "Choose how to split this expense.";
  } else if (texts.size !== form.entries.length || participants.length !== texts.size) {
    errors.split = "Each person must be in this group and listed once.";
  } else if (participants.length === 0) {
    errors.split = "Choose at least one person.";
  }
  if (errors.split) return { ok: false, errors };

  let values: number[] | null = null;
  if (type !== "equal") {
    const parsed = participants.map((id) => parseEntry(type, texts.get(id)!));
    parsed.forEach((p, i) => {
      if (typeof p === "string") errors[`split.${participants[i]}`] = p;
    });
    if (parsed.every((p) => typeof p === "number")) {
      values = parsed;
      const sum = values.reduce((a, b) => a + b, 0);
      if (type === "exact" && amountCents !== null && sum !== amountCents) {
        errors.split = `Amounts add up to ${formatCents(sum)}, not ${formatCents(amountCents)}.`;
      }
      if (type === "percent" && sum !== 100_00) {
        errors.split = `Percentages add up to ${hundredthsToText(sum)}%, not 100%.`;
      }
    }
  }
  if (Object.keys(errors).length > 0 || amountCents === null) return { ok: false, errors };

  const amounts =
    type === "exact" ? values! : allocate(amountCents, values ?? participants.map(() => 1));
  const splits = participants.map((memberId, i) => ({
    memberId,
    amountCents: amounts[i],
    value: values ? values[i] : null,
  }));
  return {
    ok: true,
    value: { description, amountCents, date: form.date, payerId: form.payerId, splitType: type, splits },
  };
}

export function validatePayment(form: PaymentForm, memberIds: string[]): Validated<PaymentData> {
  const errors: Errors = {};
  const amountCents = checkAmount(form.amount, errors);
  if (!isRealDate(form.date)) errors.date = "Enter a valid date.";
  if (!memberIds.includes(form.fromId)) errors.fromId = "Choose who paid.";
  if (!memberIds.includes(form.toId)) errors.toId = "Choose who received it.";
  else if (form.fromId === form.toId) errors.toId = "Choose two different people.";
  if (Object.keys(errors).length > 0 || amountCents === null) return { ok: false, errors };
  return { ok: true, value: { fromId: form.fromId, toId: form.toId, amountCents, date: form.date } };
}
