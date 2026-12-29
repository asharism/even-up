"use client";

import { CheckIcon, CopyIcon, ExternalLinkIcon, SendIcon } from "lucide-react";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useGroup } from "@/components/use-group";
import { sheetUrl } from "@/lib/store";
import { cn } from "@/lib/utils";

export function ShareCard() {
  const { group } = useGroup();
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/group?id=${group.id}`;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Share this group</h2>
        </CardTitle>
        <CardDescription>Both steps are needed: the link alone doesn&apos;t give anyone access.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-col items-start gap-2">
          <p>1. Open the Sheet, press Share, and add each person&apos;s Google email as an Editor.</p>
          <a
            href={sheetUrl(group.id)}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <ExternalLinkIcon data-icon="inline-start" />
            Open in Google Sheets
          </a>
        </div>
        <Field>
          <FieldLabel htmlFor="invite-link">2. Send them this invite link</FieldLabel>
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
            The first time, they sign in with that Google account and choose the group&apos;s file.
          </FieldDescription>
        </Field>
      </CardContent>
    </Card>
  );
}
