"use client";

import { type ReactElement, type ReactNode, useState } from "react";
import { DialogForm, FormDialog, useFormDialog } from "@/components/form-dialog";
import { FormError, LabelledField, SubmitButton } from "@/components/form-parts";
import { notify } from "@/components/notice";
import { Input } from "@/components/ui/input";
import { useSubmit } from "@/components/use-submit";

type Props = {
  title: string;
  label: string;
  submitLabel: string;
  savedNotice?: string;
  initialName?: string;
  action: (name: string) => Promise<void>;
};

/** One-field dialog for naming a group or a member. */
export function NameDialog({
  trigger,
  children,
  ...form
}: Props & { trigger: ReactElement; children: ReactNode }) {
  return (
    <FormDialog title={form.title} trigger={trigger} focusId="name" form={<NameForm {...form} />}>
      {children}
    </FormDialog>
  );
}

function NameForm({ label, submitLabel, savedNotice, initialName = "", action }: Props) {
  const { close } = useFormDialog();
  const [name, setName] = useState(initialName);
  // Kept from when the dialog opened, so a refresh in the meantime can't hide someone else's change.
  const [save] = useState(() => action);
  const { errors, pending, submit, formRef } = useSubmit();
  return (
    <DialogForm
      formRef={formRef}
      pending={pending}
      onSubmit={() =>
        submit(
          () => save(name),
          () => {
            if (savedNotice) notify(savedNotice);
            close();
          },
        )
      }
      messages={<FormError errors={errors} />}
      actions={<SubmitButton pending={pending}>{submitLabel}</SubmitButton>}
    >
      <LabelledField id="name" label={label} error={errors.name}>
        {(control) => (
          <Input {...control} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        )}
      </LabelledField>
    </DialogForm>
  );
}
