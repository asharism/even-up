"use client";

import { TriangleAlertIcon } from "lucide-react";
import { SignInButton, useAuthStatus } from "@/components/sign-in";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { AppError } from "@/lib/errors";

/** Says why loading failed and offers the way out: sign in again, or try again. */
export function LoadProblem({
  error,
  title,
  onRetry,
}: {
  error: AppError | null;
  title: string;
  onRetry: () => void;
}) {
  const status = useAuthStatus();
  if (status !== "expired" && !error) return null;
  return (
    <Alert>
      <TriangleAlertIcon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        {status === "expired" ? "Your Google sign-in has expired." : error?.message}
        {status === "expired" ? (
          <SignInButton>Sign in again</SignInButton>
        ) : (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
