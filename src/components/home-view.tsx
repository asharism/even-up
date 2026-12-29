"use client";

import { ChevronRightIcon, PlusIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
import { formatCents } from "@/lib/money";
import { createGroup, type GroupSummary, loadStanding, type Standing } from "@/lib/store";

/** Each one costs a request to Google, so only the most recently changed groups get a standing. */
const MAX_STANDINGS = 10;

export function HomeView({ groups }: { groups: GroupSummary[] }) {
  const router = useRouter();
  const newGroup = (
    <NameDialog
      title="New group"
      label="Group name"
      submitLabel="Create group"
      action={async (name) => {
        const id = await createGroup(name, window.location.origin);
        router.push(`/group?id=${id}`);
      }}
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
            A group is any set of people who share costs: a household, a trip, a regular dinner. Each
            one is saved as a Google Sheet in your Drive. To join someone else&apos;s, open the link
            they sent you.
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
        {groups.map((group, i) => (
          <li key={group.id}>
            <Link
              href={`/group?id=${group.id}`}
              className="flex items-center gap-4 p-4 outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-medium">{group.name}</span>
                <span className="truncate text-sm text-muted-foreground">
                  {group.shared ? "Shared with you" : "Created by you"}
                </span>
                {i < MAX_STANDINGS && <StandingLine group={group} />}
              </span>
              <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function describe(standing: Standing): string {
  switch (standing.kind) {
    case "problem":
      return "Some rows need fixing";
    case "no-people":
      return "No people yet";
    case "no-expenses":
      return "No expenses yet";
    case "even":
      return "Everyone is even";
    case "owing": {
      const { payments, names } = standing;
      const [{ fromId, toId, amountCents }] = payments;
      const more = payments.length - 1;
      const rest = more === 0 ? "" : `, and ${more} more ${more === 1 ? "payment" : "payments"}`;
      return `To settle: ${names.get(fromId)} pays ${names.get(toId)} ${formatCents(amountCents)}${rest}`;
    }
  }
}

function StandingLine({ group }: { group: GroupSummary }) {
  const [text, setText] = useState("Checking balances…");
  useEffect(() => {
    let current = true;
    loadStanding(group).then(
      (standing) => current && setText(describe(standing)),
      () => current && setText("Open to see the balances"),
    );
    return () => {
      current = false;
    };
  }, [group]);
  return <span className="text-sm break-words tabular-nums">{text}</span>;
}
