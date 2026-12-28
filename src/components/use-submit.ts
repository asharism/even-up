"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { SaveResult } from "@/lib/data";
import type { Errors } from "@/lib/validation";

/** Runs a data change, tracks pending state and moves focus to the first invalid field. */
export function useSubmit() {
  const [errors, setErrors] = useState<Errors>({});
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (Object.keys(errors).length > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [errors]);

  function submit(action: () => Promise<SaveResult>, onSaved?: () => void) {
    startTransition(async () => {
      try {
        const result = await action();
        setErrors(result.ok ? {} : result.errors);
        if (result.ok) onSaved?.();
      } catch (error) {
        unstable_rethrow(error); // lets redirects through
        setErrors({ form: "That didn't save. Check that Even Up is still running, then try again." });
      }
    });
  }

  return { errors, setErrors, pending, submit, formRef };
}
