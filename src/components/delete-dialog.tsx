"use client";

import { type ReactElement, type ReactNode, useState } from "react";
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
import { useSubmit } from "@/components/use-submit";

type Props = { title: string; description: string; action: () => Promise<void> };

export function DeleteDialog({
  trigger,
  children,
  ...confirm
}: Props & { trigger: ReactElement; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={trigger}>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <Confirm {...confirm} onDeleted={() => setOpen(false)} />
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Confirm({ title, description, action, onDeleted }: Props & { onDeleted: () => void }) {
  // Kept from when the dialog opened, so a refresh in the meantime can't hide someone else's change.
  const [remove] = useState(() => action);
  const { errors, pending, submit } = useSubmit();
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
      </AlertDialogHeader>
      <FormError errors={errors} />
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <Button variant="destructive" disabled={pending} onClick={() => submit(remove, onDeleted)}>
          {pending && <Spinner data-icon="inline-start" />}
          Delete
        </Button>
      </AlertDialogFooter>
    </>
  );
}
