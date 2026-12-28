"use client";

import { type ReactElement, type ReactNode, useState } from "react";
import { FormError, LabelledField, SubmitButton } from "@/components/form-parts";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useSubmit } from "@/components/use-submit";

type Props = {
  title: string;
  label: string;
  submitLabel: string;
  initialName?: string;
  action: (name: string) => Promise<void>;
};

/** One-field dialog for naming a group or a member. */
export function NameDialog({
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
          <DialogTitle>{form.title}</DialogTitle>
        </DialogHeader>
        <NameForm {...form} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function NameForm({ label, submitLabel, initialName = "", action, onSaved }: Omit<Props, "title"> & { onSaved: () => void }) {
  const [name, setName] = useState(initialName);
  // Kept from when the dialog opened, so a refresh in the meantime can't hide someone else's change.
  const [save] = useState(() => action);
  const { errors, pending, submit, formRef } = useSubmit();
  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit(() => save(name), onSaved);
      }}
      className="flex flex-col gap-4"
    >
      <FieldGroup>
        <LabelledField id="name" label={label} error={errors.name}>
          {(control) => (
            <Input {...control} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
          )}
        </LabelledField>
        <FormError errors={errors} />
      </FieldGroup>
      <DialogFooter>
        <SubmitButton pending={pending}>{submitLabel}</SubmitButton>
      </DialogFooter>
    </form>
  );
}
