"use client";

import { PencilIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { LabelledField } from "@/components/form-parts";
import { NameDialog } from "@/components/name-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useSubmit } from "@/components/use-submit";
import { data, type Member } from "@/lib/data";

export function MembersCard({
  groupId,
  members,
}: {
  groupId: number;
  members: (Member & { inUse: boolean })[];
}) {
  const [name, setName] = useState("");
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
                  action={(name) => data.renameMember(groupId, member.id, name)}
                  trigger={<Button variant="ghost" size="icon-sm" aria-label={`Rename ${member.name}`} />}
                >
                  <PencilIcon />
                </NameDialog>
                {!member.inUse && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${member.name}`}
                    disabled={removing.pending}
                    onClick={() => removing.submit(() => data.removeMember(groupId, member.id))}
                  >
                    <XIcon />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {removing.errors.form && <FieldError>{removing.errors.form}</FieldError>}
        <form
          ref={formRef}
          noValidate
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (pending) return;
            submit(() => data.addMember(groupId, name), () => setName(""));
          }}
        >
          <LabelledField id="new-member" label="Add a person" error={errors.name ?? errors.form}>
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
      </CardContent>
    </Card>
  );
}
