"use client";

import { ChevronRightIcon, PlusIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { NameDialog } from "@/components/name-dialog";
import { TourOffer, useTourPlace } from "@/components/tour";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { recall } from "@/lib/device";
import { getAccountId } from "@/lib/google/api";
import { createGroup, type GroupSummary, loadStanding } from "@/lib/store";
import { tourTarget } from "@/lib/tour";
import { describeStanding, whoIsYou, youKey } from "@/lib/you";

/** Each one costs a request to Google, so only the most recently changed groups get a standing. */
const MAX_STANDINGS = 10;

export function HomeView({ groups }: { groups: GroupSummary[] }) {
  const router = useRouter();
  const empty = groups.length === 0;
  useTourPlace({ page: "home", empty });
  const newGroup = (
    <NameDialog
      title="New group"
      label="Group name"
      submitLabel="Create group"
      action={async (name) => {
        const id = await createGroup(name, window.location.origin);
        router.push(`/group?id=${id}`);
      }}
      trigger={<Button {...tourTarget("new-group")} />}
    >
      <PlusIcon data-icon="inline-start" />
      New group
    </NameDialog>
  );

  if (empty) {
    return (
      <>
        <TourOffer page="home" />
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UsersIcon />
            </EmptyMedia>
            <EmptyTitle>
              <h1 tabIndex={-1} className="outline-none">
                Start with a group
              </h1>
            </EmptyTitle>
            <EmptyDescription {...tourTarget("home-data")}>
              A group is any set of people who share costs: a household, a trip, a regular dinner. Each
              one is saved as a Google Sheet in your Drive. To join someone else&apos;s, open the link
              they sent you.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{newGroup}</EmptyContent>
        </Empty>
      </>
    );
  }

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          Groups
        </h1>
        {newGroup}
      </div>
      <TourOffer page="home" />
      <ul className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card">
        {groups.map((group, i) => (
          <li key={group.id}>
            <Link
              {...(i === 0 && tourTarget("first-group"))}
              href={`/group?id=${group.id}`}
              className="flex items-center gap-4 p-4 outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-medium">{group.name}</span>
                <span className="truncate text-sm text-muted-foreground">
                  {group.shared
                    ? group.canEdit
                      ? "Shared with you"
                      : "Shared with you · View only"
                    : "Created by you"}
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

function StandingLine({ group }: { group: GroupSummary }) {
  const [text, setText] = useState("Checking balances…");
  useEffect(() => {
    let current = true;
    Promise.all([loadStanding(group), getAccountId().catch(() => null)]).then(
      ([standing, account]) => {
        const answer = account && recall(youKey(account, group.id));
        const { you } = whoIsYou(answer, standing.group, group.canEdit);
        if (current) setText(describeStanding(standing.group, standing.nets, you));
      },
      () => current && setText("Open to see the balances"),
    );
    return () => {
      current = false;
    };
  }, [group]);
  return <span className="text-sm break-words tabular-nums">{text}</span>;
}
