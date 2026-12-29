"use client";

import { CheckIcon, CopyIcon, ExternalLinkIcon, SendIcon, XIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormError, LabelledField } from "@/components/form-parts";
import { notify } from "@/components/notice";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useGroup } from "@/components/use-group";
import { useRemote } from "@/components/use-remote";
import { useSubmit } from "@/components/use-submit";
import { type Access, listAccess, removeAccess, shareGroup, type ShareResult } from "@/lib/sharing";
import { sheetUrl } from "@/lib/store";
import { cn } from "@/lib/utils";

export function ShareCard() {
  const { group } = useGroup();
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
        <a
          href={sheetUrl(group.id)}
          target="_blank"
          rel="noreferrer"
          className={cn(buttonVariants({ variant: "outline" }), "self-start")}
        >
          <ExternalLinkIcon data-icon="inline-start" />
          Open in Google Sheets
        </a>
      </CardContent>
    </Card>
  );
}

const RESULTS: Record<ShareResult, (email: string) => string> = {
  emailed: (email) => `Shared with ${email}. Google is emailing them the invite link.`,
  already: (email) => `${email} already has access, so nothing was sent. You can send them the link yourself.`,
  upgraded: (email) => `${email} could only look before, and can now make changes. No email was sent, so tell them yourself.`,
  unsure: (email) => `Shared with ${email}, but Google may not have emailed them. Send them the link yourself.`,
};

function Invite({ link }: { link: string }) {
  const { group } = useGroup();
  const { data: access, error, reload } = useRemote(useCallback(() => listAccess(group.id), [group.id]));
  const [email, setEmail] = useState("");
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
            const outcome = await shareGroup(group, email, link);
            setResult(RESULTS[outcome](email.trim()));
            setEmail("");
            await reload();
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
        <FieldDescription>
          Google will email them the invite link. They can see and change everything in this group.
        </FieldDescription>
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
              <AccessRow key={entry.id} entry={entry} onRemoved={reload} />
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

function AccessRow({ entry, onRemoved }: { entry: Access; onRemoved: () => Promise<unknown> }) {
  const { group, account } = useGroup();
  const { id, label, email, role } = entry;
  const mine = id === account;
  return (
    <li className="flex min-h-11 items-center gap-2 py-1.5">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="break-words">{mine ? `${label} (you)` : label}</span>
        {email && email !== label && <span className="break-all text-muted-foreground">{email}</span>}
      </span>
      <span className="shrink-0 text-muted-foreground">{role}</span>
      {entry.removable && !mine && (
        <DeleteDialog
          title={`Remove access for ${email ?? label}?`}
          description="They won't be able to open this group any more. Their name, expenses and payments stay in it."
          confirmLabel="Remove access"
          action={async () => {
            await removeAccess(group.id, id);
            await onRemoved();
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
    </li>
  );
}

function InviteLink({ link }: { link: string }) {
  const { group } = useGroup();
  const [copied, setCopied] = useState(false);
  return (
    <Field>
      <FieldLabel htmlFor="invite-link">Invite link</FieldLabel>
      <div className="flex gap-2">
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
