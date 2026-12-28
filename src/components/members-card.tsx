"use client";

import { PencilIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { FormError, LabelledField } from "@/components/form-parts";
import { NameDialog } from "@/components/name-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useGroup } from "@/components/use-group";
import { useSubmit } from "@/components/use-submit";
import { membersInUse, newRow, removeMember, saveMember } from "@/lib/store";

export function MembersCard() {
  const { group, change } = useGroup();
  const { id: groupId, members } = group;
  const inUse = membersInUse(group);
  const [name, setName] = useState("");
  const [row, setRow] = useState(newRow);
  const { errors, pending, submit, formRef } = useSubmit();
  const removing = useSubmit();

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>People</h2>
        </CardTitle>
        <CardDescription>
          {members.length === 0
            ? "Add everyone who shares costs in this group."
            : "Anyone with an expense or payment has to stay in the group."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {members.length > 0 && (
          <ul className="flex flex-col divide-y">
            {members.map((member) => (
              <li key={member.id} className="flex items-center gap-1 py-1.5">
                <span className="min-w-0 flex-1 truncate">{member.name}</span>
                <NameDialog
                  title={`Rename ${member.name}`}
                  label="Name"
                  submitLabel="Save"
                  initialName={member.name}
                  action={(name) => change(() => saveMember(groupId, name, member))}
                  trigger={<Button variant="ghost" size="icon-sm" aria-label={`Rename ${member.name}`} />}
                >
                  <PencilIcon />
                </NameDialog>
                {!inUse.has(member.id) && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${member.name}`}
                    disabled={removing.pending}
                    onClick={() => removing.submit(() => change(() => removeMember(groupId, member)))}
                  >
                    <XIcon />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <FormError errors={removing.errors} />
        <form
          ref={formRef}
          noValidate
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (pending) return;
            submit(
              () => change(() => saveMember(groupId, name, row)),
              () => {
                setName("");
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
        <FormError errors={errors} />
      </CardContent>
    </Card>
  );
}
