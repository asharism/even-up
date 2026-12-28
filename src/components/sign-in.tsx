"use client";

import { LogInIcon, SettingsIcon } from "lucide-react";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { auth, type AuthStatus, loadSignIn, signIn, signOut } from "@/lib/google/auth";
import { config, missingConfig } from "@/lib/google/config";

export function useAuthStatus(): AuthStatus {
  return useSyncExternalStore(auth.subscribe, auth.getStatus, () => "signed-out");
}

export function SignInButton({ children }: { children: ReactNode }) {
  const [library, setLibrary] = useState<"loading" | "ready" | "failed">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    if (library !== "loading") return;
    loadSignIn().then(
      () => setLibrary("ready"),
      () => setLibrary("failed"),
    );
  }, [library]);

  if (library === "failed") {
    return (
      <div className="flex flex-col items-center gap-2">
        <FieldError>Google sign-in didn&apos;t load. Check your connection and any content blocker.</FieldError>
        <Button type="button" variant="outline" onClick={() => setLibrary("loading")}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-2">
      <Button
        type="button"
        disabled={library === "loading"}
        onClick={() => {
          setError("");
          signIn().catch((problem: Error) => setError(problem.message));
        }}
      >
        {library === "loading" ? <Spinner data-icon="inline-start" /> : <LogInIcon data-icon="inline-start" />}
        {children}
      </Button>
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

export function SignOutButton() {
  if (useAuthStatus() === "signed-out") return null;
  return (
    <Button variant="ghost" onClick={signOut}>
      Sign out
    </Button>
  );
}

/** Shows its children once someone has signed in, and keeps them when the session expires. */
export function RequireSignIn({ children }: { children: ReactNode }) {
  const status = useAuthStatus();
  if (!config.clientId) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SettingsIcon />
          </EmptyMedia>
          <EmptyTitle>
            <h1>Even Up isn&apos;t set up yet</h1>
          </EmptyTitle>
          <EmptyDescription>
            Whoever runs this site needs to add these settings and build it again. The README explains
            where to find each one.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <ul className="flex flex-col gap-1 font-mono text-xs break-all">
            {missingConfig.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </EmptyContent>
      </Empty>
    );
  }
  if (status !== "signed-out") {
    return (
      <>
        {missingConfig.length > 0 && (
          <Alert>
            <SettingsIcon />
            <AlertTitle>Opening shared groups isn&apos;t set up yet</AlertTitle>
            <AlertDescription>
              Your own groups work. Invite links need {missingConfig.join(" and ")}. See the README.
            </AlertDescription>
          </Alert>
        )}
        {children}
      </>
    );
  }
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyTitle>
          <h1>Split shared costs, stay even</h1>
        </EmptyTitle>
        <EmptyDescription>
          Even Up keeps each group in a Google Sheet that you own and share. It can open only the files
          it made or that you choose for it, not the rest of your Drive.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <SignInButton>Sign in with Google</SignInButton>
      </EmptyContent>
    </Empty>
  );
}
