"use client";

import { type ReactElement, type ReactNode, useEffect, useState } from "react";
import { FormError } from "@/components/form-parts";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useBack } from "@/components/use-back";
import { useSubmit } from "@/components/use-submit";

type Props = {
  title: string;
  description: string;
  confirmLabel?: string;
  action: () => Promise<void>;
  onDeleted?: () => void;
};

export function DeleteDialog({
  trigger,
  children,
  onDeleted,
  ...confirm
}: Props & { trigger: ReactElement; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useBack(open, () => {
    if (!deleting) setOpen(false);
    return !deleting;
  });
  return (
    <AlertDialog open={open} onOpenChange={(next) => !deleting && setOpen(next)}>
      <AlertDialogTrigger render={trigger}>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <Confirm
          {...confirm}
          setDeleting={setDeleting}
          onDeleted={() => {
            setOpen(false);
            onDeleted?.();
          }}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Confirm({
  title,
  description,
  confirmLabel = "Delete",
  action,
  onDeleted,
  setDeleting,
}: Props & { setDeleting: (deleting: boolean) => void }) {
  // Kept from when the dialog opened, so a refresh in the meantime can't hide someone else's change.
  const [remove] = useState(() => action);
  const { errors, pending, submit } = useSubmit();
  useEffect(() => setDeleting(pending), [pending, setDeleting]);
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
      </AlertDialogHeader>
      <FormError errors={errors} />
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
        <Button variant="destructive" disabled={pending} onClick={() => submit(remove, onDeleted)}>
          {pending && <Spinner data-icon="inline-start" />}
          {confirmLabel}
        </Button>
      </AlertDialogFooter>
    </>
  );
}
