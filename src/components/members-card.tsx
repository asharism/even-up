"use client";

import { PencilIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { ChangeYou } from "@/components/ask-you";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormError, LabelledField } from "@/components/form-parts";
import { NameDialog } from "@/components/name-dialog";
import { notify } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useGroup } from "@/components/use-group";
import { useSubmit } from "@/components/use-submit";
import { useYou } from "@/components/use-you";
import { membersInUse, newRow, removeMember, saveMember } from "@/lib/store";
import { tourTarget } from "@/lib/tour";
import type { People } from "@/lib/you";

/** A person in a list, marked if it is the one using the app. */
export function MemberName({ id, people }: { id: string; people: People }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <span className="truncate">{people.names.get(id)}</span>
      {id === people.you && (
        <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium">You</span>
      )}
    </span>
  );
}

export function MembersCard() {
  const { group, account, change } = useGroup();
  const { id: groupId, members, canEdit } = group;
  const { ask, people } = useYou();
  const inUse = membersInUse(group);
  const [name, setName] = useState("");
  const [row, setRow] = useState(newRow);
  const { errors, pending, submit, formRef } = useSubmit();

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>People</h2>
        </CardTitle>
        <CardDescription>
          {members.length === 0
            ? canEdit
              ? "Add everyone who shares costs in this group."
              : "Nobody has been added yet."
            : canEdit
              ? "Anyone with an expense or payment has to stay in the group."
              : "The people who share costs in this group."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {members.length > 0 && (
          <ul className="flex flex-col divide-y">
            {members.map((member) => (
              <li key={member.id} className="flex items-center gap-1 py-1.5">
                <MemberName id={member.id} people={people} />
                {canEdit && (
                  <NameDialog
                    title={`Rename ${member.name}`}
                    label="Name"
                    submitLabel="Save"
                    savedNotice="Name saved"
                    initialName={member.name}
                    action={(name) => change(() => saveMember(groupId, name, member))}
                    trigger={<Button variant="ghost" size="icon-sm" aria-label={`Rename ${member.name}`} />}
                  >
                    <PencilIcon />
                  </NameDialog>
                )}
                {canEdit && !inUse.has(member.id) && (
                  <DeleteDialog
                    title={`Remove ${member.name}?`}
                    description="They aren't part of any expense or payment, so no balance changes."
                    confirmLabel="Remove"
                    action={() => change(() => removeMember(groupId, member))}
                    onDeleted={() => notify(`${member.name} removed`)}
                    trigger={<Button variant="ghost" size="icon-sm" aria-label={`Remove ${member.name}`} />}
                  >
                    <XIcon />
                  </DeleteDialog>
                )}
              </li>
            ))}
          </ul>
        )}
        {canEdit && account && members.length > 0 && !ask && <ChangeYou />}
        {canEdit && (
          <form
            ref={formRef}
            noValidate
            className="flex items-end gap-2"
            {...tourTarget("add-person")}
            onSubmit={(e) => {
              e.preventDefault();
              if (pending) return;
              submit(
                () => change(() => saveMember(groupId, name, row)),
                () => {
                  // Someone adding several people may already be typing the next name.
                  setName((current) => (current === name ? "" : current));
                  setRow(newRow());
                },
              );
            }}
          >
            <LabelledField id="new-member" label="Add a person" error={errors.name}>
              {(control) => (
                <Input
                  {...control}
                  autoComplete="off"
                  placeholder="Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              )}
            </LabelledField>
            <Button type="submit" variant="outline">
              {pending ? <Spinner data-icon="inline-start" /> : <PlusIcon data-icon="inline-start" />}
              Add
            </Button>
          </form>
        )}
        <FormError errors={errors} />
      </CardContent>
    </Card>
  );
}
