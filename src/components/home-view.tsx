"use client";

import { ChevronRightIcon, PlusIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { NameDialog } from "@/components/name-dialog";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { data, type GroupSummary } from "@/lib/data";

export function HomeView({ groups }: { groups: GroupSummary[] }) {
  const newGroup = (
    <NameDialog
      title="New group"
      label="Group name"
      submitLabel="Create group"
      action={data.createGroup}
      trigger={<Button />}
    >
      <PlusIcon data-icon="inline-start" />
      New group
    </NameDialog>
  );

  if (groups.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <UsersIcon />
          </EmptyMedia>
          <EmptyTitle>
            <h1>Start with a group</h1>
          </EmptyTitle>
          <EmptyDescription>
            A group is any set of people who share costs: a household, a trip, a regular dinner.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>{newGroup}</EmptyContent>
      </Empty>
    );
  }

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Groups</h1>
        {newGroup}
      </div>
      <ul className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card">
        {groups.map((group) => (
          <li key={group.id}>
            <Link
              href={`/groups/${group.id}`}
              className="flex items-center gap-4 p-4 outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-medium">{group.name}</span>
                <span className="truncate text-sm text-muted-foreground">
                  {group.memberNames.join(", ") || "Nobody added yet"}
                </span>
              </span>
              <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
