"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { notify } from "@/components/notice";
import { AppError, GoogleError, InputError } from "@/lib/errors";
import type { Errors } from "@/lib/validation";

function toErrors(error: unknown): Errors {
  if (error instanceof InputError) return error.errors;
  if (error instanceof GoogleError && error.kind === "signed-out") {
    return { form: error.message, signedOut: "yes" };
  }
  if (error instanceof AppError) return { form: error.message };
  console.error(error);
  return { form: "Something went wrong in Even Up, so this may not be saved. Reload the page to check." };
}

/** Still there, but in a closed panel. */
export const isHidden = (form: HTMLElement | null) => form !== null && form.getClientRects().length === 0;

/** Runs a change, tracks pending state and moves focus to the first invalid field. */
export function useSubmit() {
  const [errors, setErrors] = useState<Errors>({});
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (Object.keys(errors).length > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [errors]);

  function submit(action: () => Promise<void>, onSaved?: () => void) {
    startTransition(async () => {
      try {
        await action();
        setErrors({});
        onSaved?.();
      } catch (error) {
        const errors = toErrors(error);
        setErrors(errors);
        // In a panel closed meanwhile it would only be seen once that is opened again.
        if (errors.form && isHidden(formRef.current)) notify(errors.form, false);
      }
    });
  }

  return { errors, setErrors, pending, submit, formRef };
}
