"use client";

import { LogInIcon, SettingsIcon } from "lucide-react";
import { Fragment, type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { AppFrame } from "@/components/app-frame";
import { notify } from "@/components/notice";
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
import { auth, type AuthStatus, loadSignIn, signIn } from "@/lib/google/auth";
import { recall, remember } from "@/lib/device";
import { getAccountId, isSamePerson } from "@/lib/google/api";
import { config, missingConfig } from "@/lib/google/config";

export function useAuthStatus(): AuthStatus {
  return useSyncExternalStore(auth.subscribe, auth.getStatus, () => "signed-out");
}

/** Changes when what is on screen stops belonging to whoever is signed in. */
export function useSession(): number {
  return useSyncExternalStore(auth.subscribe, auth.getSession, () => 0);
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
          signIn(isSamePerson).then(
            (same) => {
              remember("returning", "yes");
              getAccountId().catch(() => {}); // known from now on, for when this session expires
              if (!same) notify("The page started over, because you may have signed in with a different account.", false);
            },
            (problem: Error) => setError(problem.message),
          );
        }}
      >
        {library === "loading" ? <Spinner data-icon="inline-start" /> : <LogInIcon data-icon="inline-start" />}
        {children}
      </Button>
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

const noChanges = () => () => {};

export function SetupAlert() {
  if (missingConfig.length === 0) return null;
  return (
    <Alert>
      <SettingsIcon />
      <AlertTitle>Opening shared groups isn&apos;t set up yet</AlertTitle>
      <AlertDescription>
        Your own groups work. Invite links need {missingConfig.join(" and ")}. See SELF-HOSTING.md.
      </AlertDescription>
    </Alert>
  );
}

/** Shows its children once someone has signed in, and keeps them when the session expires, until someone else signs in. */
export function RequireSignIn({ forGroup, children }: { forGroup?: boolean; children: ReactNode }) {
  const status = useAuthStatus();
  const session = useSession();
  const returning = useSyncExternalStore(noChanges, () => recall("returning") !== null, () => false);
  // By now React knows whether someone is signed in. See RESTORING_SCRIPT.
  useEffect(() => {
    delete document.documentElement.dataset.restoring;
    // As after signing in: known from now on, for when this session expires.
    if (auth.getStatus() === "signed-in") getAccountId().catch(() => {});
  }, []);
  if (!config.clientId) {
    return (
      <AppFrame back={forGroup} showGroups={false}>
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SettingsIcon />
            </EmptyMedia>
            <EmptyTitle>
              <h1>Even Up isn&apos;t set up yet</h1>
            </EmptyTitle>
            <EmptyDescription>
              Whoever runs this site needs to add these settings and build it again. The self-hosting guide
              (SELF-HOSTING.md) explains where to find each one.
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
      </AppFrame>
    );
  }
  if (status !== "signed-out") {
    return <Fragment key={session}>{children}</Fragment>;
  }
  return (
    <AppFrame back={forGroup} showGroups={false}>
      <Empty className="border in-data-[restoring]:invisible">
        <EmptyHeader>
          <EmptyTitle>
            <h1>
              {forGroup ? "Sign in to open this group" : returning ? "Welcome back" : "Split shared costs, stay even"}
            </h1>
          </EmptyTitle>
          <EmptyDescription>
            {returning
              ? "Signing in with Google lasts about an hour in this tab. Your groups are safe in Google Drive."
              : forGroup
                ? "Even Up splits shared costs, and keeps this group in a Google Sheet. Use the Google account it was shared with. Even Up can't see the rest of your Drive."
                : "Even Up keeps each group in a Google Sheet that you own and share. It can open only the files it made or that you choose for it, not the rest of your Drive."}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <SignInButton>Sign in with Google</SignInButton>
        </EmptyContent>
      </Empty>
    </AppFrame>
  );
}
