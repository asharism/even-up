"use client";

import { useState } from "react";
import { FormDialog, useFormDialog } from "@/components/form-dialog";
import { FormError, LabelledField } from "@/components/form-parts";
import { notify } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useGroup } from "@/components/use-group";
import { useSubmit } from "@/components/use-submit";
import { useYou } from "@/components/use-you";
import { newRow, saveMember } from "@/lib/store";

const WHY = "Even Up can then show what you owe and fill in your name. It's only remembered on this device.";

/** Asked once per group. It waits in the page instead of blocking it. */
export function AskYou() {
  return (
    <div className="rounded-xl bg-muted/60 p-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">Which one is you?</h2>
          <p className="text-sm text-muted-foreground">{WHY}</p>
        </div>
        <div className="shrink-0 lg:max-w-md lg:flex-1">
          <Choices onDone={() => document.getElementById("group-name")?.focus({ preventScroll: true })} skipLabel="Skip" />
        </div>
      </div>
    </div>
  );
}

/** Shows the current answer and lets it be changed. */
export function ChangeYou() {
  const { you, people } = useYou();
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="min-w-0 break-words text-muted-foreground">
        {you ? `You are ${people.names.get(you)} on this device.` : "You haven't said which one is you."}
      </p>
      <FormDialog
        title="Which one is you?"
        description={WHY}
        trigger={<Button variant="outline" size="sm" aria-label={you ? "Change which one is you" : "Choose which one is you"} />}
        form={<ChangeForm />}
      >
        {you ? "Change" : "Choose"}
      </FormDialog>
    </div>
  );
}

function ChangeForm() {
  const { close } = useFormDialog();
  return (
    <div className="min-h-0 overflow-y-auto px-4 pt-1 pb-4">
      <Choices onDone={close} skipLabel="None of these" />
    </div>
  );
}

function Choices({ onDone, skipLabel }: { onDone: () => void; skipLabel: string }) {
  const { group, change } = useGroup();
  const { you, choose, skip } = useYou();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [row] = useState(newRow);
  const { errors, pending, submit, formRef } = useSubmit();

  const pick = (id: string, chosen: string) => {
    choose(id);
    notify(`You are ${chosen} in this group`);
    onDone();
  };

  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex flex-wrap gap-2">
        {group.members.map((member) => (
          <Button
            key={member.id}
            variant={member.id === you ? "default" : "outline"}
            aria-pressed={member.id === you}
            disabled={pending}
            className="max-w-full"
            onClick={() => pick(member.id, member.name)}
          >
            <span className="truncate">{member.name}</span>
          </Button>
        ))}
      </div>
      {adding ? (
        <form
          ref={formRef}
          noValidate
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (pending) return;
            submit(
              () => change(() => saveMember(group.id, name, row)),
              () => pick(row.id, name.trim()),
            );
          }}
        >
          <div className="flex items-end gap-2">
            <LabelledField id="your-name" label="Your name" error={errors.name}>
              {(control) => (
                <Input {...control} autoFocus autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
              )}
            </LabelledField>
            <Button type="submit">
              {pending && <Spinner data-icon="inline-start" />}
              Add me
            </Button>
          </div>
          <FormError errors={errors} />
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {group.canEdit && (
            <Button variant="secondary" onClick={() => setAdding(true)}>
              I&apos;m not listed
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => {
              skip();
              onDone();
            }}
          >
            {skipLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
