"use client";

import { CheckIcon, CopyIcon, ExternalLinkIcon, SendIcon, XIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormError, LabelledField } from "@/components/form-parts";
import { notify } from "@/components/notice";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useGroup } from "@/components/use-group";
import { useRemote } from "@/components/use-remote";
import { useSubmit } from "@/components/use-submit";
import { InputError } from "@/lib/errors";
import {
  type Access,
  changeRole,
  listAccess,
  removeAccess,
  type Role,
  shareGroup,
  type ShareResult,
} from "@/lib/sharing";
import { sheetUrl } from "@/lib/store";
import { tourTarget } from "@/lib/tour";
import { cn } from "@/lib/utils";

export function ShareCard() {
  const { group } = useGroup();
  const sheetLink = (
    <a
      href={sheetUrl(group.id)}
      target="_blank"
      rel="noreferrer"
      className={cn(buttonVariants({ variant: "outline" }), "self-start")}
      {...tourTarget("sheet-link")}
    >
      <ExternalLinkIcon data-icon="inline-start" />
      Open in Google Sheets
    </a>
  );
  if (!group.canEdit) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>The group&apos;s Sheet</h2>
          </CardTitle>
          <CardDescription>This group is kept in a Google Sheet, which you can look at too.</CardDescription>
        </CardHeader>
        <CardContent>
          {sheetLink}
        </CardContent>
      </Card>
    );
  }
  const link = `${window.location.origin}/group?id=${group.id}`;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Share this group</h2>
        </CardTitle>
        <CardDescription>
          {group.canShare
            ? "Invite people by email. The link alone doesn't give anyone access."
            : "Google doesn't let your account invite people to this group. Ask whoever created it. The link works for people who already have access."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {group.canShare && <Invite link={link} />}
        <InviteLink link={link} />
        {sheetLink}
      </CardContent>
    </Card>
  );
}

function resultMessage(outcome: ShareResult, email: string, role: Role): string {
  const trimmed = email.trim();
  if (outcome === "already") {
    return `${trimmed} already has access, so nothing was sent. You can change what they can do under Who has access.`;
  }
  if (outcome === "upgraded") {
    return `${trimmed} could only look before, and can now make changes. No email was sent, so tell them yourself.`;
  }
  const shared = `Shared with ${trimmed}${role === "reader" ? " to view" : ""}`;
  return outcome === "emailed"
    ? `${shared}. Google is emailing them the invite link.`
    : `${shared}, but Google may not have emailed them. Send them the link yourself.`;
}

const HINTS: Record<Role, string> = {
  writer:
    "Google will email them the invite link. They can see and change everything in this group.",
  reader:
    "Google will email them the invite link. They can look at everything in this group but change nothing, and they aren't part of any split.",
};

function Invite({ link }: { link: string }) {
  const { group, refresh } = useGroup();
  const { data: access, error, reload } = useRemote(useCallback(() => listAccess(group.id), [group.id]));
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("writer");
  const [result, setResult] = useState("");
  const { errors, setErrors, pending, submit, formRef } = useSubmit();

  return (
    <>
      <form
        ref={formRef}
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (pending) return;
          setResult("");
          submit(async () => {
            try {
              const outcome = await shareGroup(group, email, link, role);
              setResult(resultMessage(outcome, email, role));
              setEmail("");
              setRole("writer");
              await reload();
            } catch (error) {
              if (!(error instanceof InputError)) void refresh(); // your own access may have changed
              throw error;
            }
          });
        }}
      >
        <LabelledField id="invite-email" label="Their Google email" error={errors.email}>
          {(control) => (
            <Input
              {...control}
              type="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="name@gmail.com"
              readOnly={pending}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrors({});
                setResult("");
              }}
            />
          )}
        </LabelledField>
        <Field {...tourTarget("share-role")}>
          <FieldLabel>What they can do</FieldLabel>
          <ToggleGroup
            aria-label="What they can do"
            variant="outline"
            spacing={0}
            className="w-full"
            value={[role]}
            onValueChange={([next]) => {
              if (next) setRole(next as Role);
            }}
          >
            <ToggleGroupItem
              value="writer"
              className="flex-1 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              Can edit
            </ToggleGroupItem>
            <ToggleGroupItem
              value="reader"
              className="flex-1 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              Can view
            </ToggleGroupItem>
          </ToggleGroup>
          <FieldDescription>{HINTS[role]}</FieldDescription>
        </Field>
        <Button type="submit" disabled={pending} className="sm:self-start">
          {pending ? <Spinner data-icon="inline-start" /> : <SendIcon data-icon="inline-start" />}
          {pending ? "Sharing…" : "Share and email them"}
        </Button>
        <FormError errors={errors} />
        <p role="status" className="font-medium break-words empty:hidden">
          {result}
        </p>
      </form>

      <section aria-labelledby="access" className="flex flex-col gap-1">
        <h3 id="access" tabIndex={-1} className="font-medium outline-none">
          Who has access
        </h3>
        {access && (
          <ul className="flex flex-col divide-y">
            {access.map((entry) => (
              <AccessRow key={entry.id} entry={entry} onChanged={reload} />
            ))}
          </ul>
        )}
        {error && (
          <div className="flex flex-col items-start gap-2">
            <p className="text-muted-foreground">{error.message}</p>
            <Button variant="outline" size="sm" onClick={() => void reload()}>
              Try again
            </Button>
          </div>
        )}
        {!access && !error && <p className="text-muted-foreground">Checking…</p>}
      </section>
    </>
  );
}

function AccessRow({
  entry,
  onChanged,
}: {
  entry: Access;
  onChanged: () => Promise<unknown>;
}) {
  const { group, account, refresh } = useGroup();
  const { id, label, email, role, access } = entry;
  const mine = id === account; // unknown without an account, and then nobody can be changed
  const [pending, setPending] = useState(false);
  const [rowError, setRowError] = useState("");

  const switchRole = async (next: Role) => {
    if (pending || (next === "writer" && access === "edit") || (next === "reader" && access === "view")) return;
    setRowError("");
    setPending(true);
    try {
      await changeRole(group.id, id, next);
      await onChanged();
      notify(`${email ?? label} can now ${next === "reader" ? "only view" : "edit"}`);
    } catch (err) {
      void refresh();
      setRowError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  };

  const roleControl =
    access && !mine && account ? (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="sm"
              aria-busy={pending}
              className="shrink-0"
              aria-label={`Change what ${email ?? label} can do, now ${role}`}
            />
          }
        >
          {pending ? <Spinner /> : role}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup
            value={access}
            onValueChange={(v) => void switchRole(v === "view" ? "reader" : "writer")}
          >
            <DropdownMenuRadioItem closeOnClick value="edit">
              Can edit
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem closeOnClick value="view">
              Can view
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    ) : (
      <span className="shrink-0 text-muted-foreground">{role}</span>
    );

  return (
    <li className="flex flex-col gap-1 py-1.5">
      <div className="flex min-h-11 items-center gap-2">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="break-words">{mine ? `${label} (you)` : label}</span>
          {email && email !== label && <span className="break-all text-muted-foreground">{email}</span>}
        </span>
        {roleControl}
        {entry.removable && account && !mine && (
          <DeleteDialog
            title={`Remove access for ${email ?? label}?`}
            description="They won't be able to open this group any more. Their name, expenses and payments stay in it."
            confirmLabel="Remove access"
            action={async () => {
              try {
                await removeAccess(group.id, id);
                await onChanged();
              } catch (error) {
                void refresh();
                throw error;
              }
            }}
            onDeleted={() => {
              notify("Access removed");
              document.getElementById("access")?.focus(); // the row that had focus is gone
            }}
            trigger={<Button variant="ghost" size="icon-sm" aria-label={`Remove access for ${email ?? label}`} />}
          >
            <XIcon />
          </DeleteDialog>
        )}
      </div>
      {rowError && <FormError errors={{ form: rowError }} />}
    </li>
  );
}

function InviteLink({ link }: { link: string }) {
  const { group } = useGroup();
  const [copied, setCopied] = useState(false);
  return (
    <Field>
      <FieldLabel htmlFor="invite-link">Invite link</FieldLabel>
      <div className="flex gap-2" {...tourTarget("share-link")}>
        <Input id="invite-link" readOnly value={link} onFocus={(e) => e.target.select()} />
        <Button
          variant="outline"
          onClick={() =>
            navigator.clipboard.writeText(link).then(
              () => setCopied(true),
              () => document.getElementById("invite-link")?.focus(), // selects it, to copy by hand
            )
          }
        >
          {copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
          <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
        </Button>
      </div>
      {typeof navigator.share === "function" && (
        <Button
          variant="outline"
          className="hidden pointer-coarse:flex"
          onClick={() => {
            // Rejects when the user closes the share sheet, which needs no message.
            navigator.share({ title: `${group.name} on Even Up`, url: link }).catch(() => {});
          }}
        >
          <SendIcon data-icon="inline-start" />
          Send link
        </Button>
      )}
      <FieldDescription>
        The first time they open it, they sign in with the email it was shared with, press Choose the file, and
        select this group.
      </FieldDescription>
    </Field>
  );
}
