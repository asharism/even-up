"use client";

import type { ReactNode } from "react";
import { SignInButton, useAuthStatus } from "@/components/sign-in";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import type { Member } from "@/lib/store";
import type { Errors } from "@/lib/validation";

/** Props that tie a control to its label and inline error. */
type ControlProps = { id: string; "aria-invalid"?: true; "aria-describedby"?: string };

export function LabelledField({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: (control: ControlProps) => ReactNode;
}) {
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children(error ? { id, "aria-invalid": true, "aria-describedby": `${id}-error` } : { id })}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  );
}

export function AmountInput({
  value,
  onChange,
  ...control
}: ControlProps & { value: string; onChange: (value: string) => void }) {
  return (
    <InputGroup>
      <InputGroupAddon>$</InputGroupAddon>
      <InputGroupInput
        {...control}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </InputGroup>
  );
}

export function MemberSelect({
  members,
  you,
  value,
  onChange,
  ...control
}: ControlProps & { members: Member[]; you: string | null; value: string; onChange: (id: string) => void }) {
  return (
    <NativeSelect
      {...control}
      className="w-full"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {members.map((m) => (
        <NativeSelectOption key={m.id} value={m.id}>
          {m.id === you ? `${m.name} (you)` : m.name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

/** A problem that belongs to no single field. Signing in again here keeps what was typed. */
export function FormError({ errors }: { errors: Errors }) {
  const status = useAuthStatus();
  if (!errors.form) return null;
  if (!errors.signedOut) return <FieldError>{errors.form}</FieldError>;
  if (status === "signed-in") {
    return <FieldDescription role="status">You&apos;re signed in again. Nothing was saved yet, so try again now.</FieldDescription>;
  }
  return (
    <div className="flex flex-col items-start gap-2">
      <FieldError>{errors.form}</FieldError>
      <SignInButton>Sign in again</SignInButton>
    </div>
  );
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <Button type="submit" disabled={pending} className="ml-auto max-sm:flex-1">
      {pending && <Spinner data-icon="inline-start" />}
      {pending ? "Saving…" : children}
    </Button>
  );
}
