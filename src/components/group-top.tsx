"use client";

import { ArrowLeftIcon, ChartColumnIcon, PencilIcon, PlusIcon, RefreshCwIcon, Trash2Icon, UserPlusIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type RefObject } from "react";
import { DeleteDialog } from "@/components/delete-dialog";
import { ExpenseDialog } from "@/components/expense-dialog";
import { GroupNav } from "@/components/group-nav";
import { NameDialog } from "@/components/name-dialog";
import { notify } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { leaveDialogs } from "@/components/use-back";
import { useGroup } from "@/components/use-group";
import { useGroups } from "@/components/use-groups";
import { useYou } from "@/components/use-you";
import { useScrolledPast } from "@/components/use-scrolled-past";
import type { Net } from "@/lib/balances";
import { formatCents } from "@/lib/money";
import { deleteGroup, renameGroup } from "@/lib/store";
import { shareTarget, tourTarget } from "@/lib/tour";
import { cn } from "@/lib/utils";
import { describeStanding, heldNote } from "@/lib/you";

type Panel = "people" | "share" | "recap";

export function GroupTitleBlock({
  sentinelRef,
  nets,
  isNew,
  onOpenPanel,
}: {
  sentinelRef: RefObject<HTMLDivElement | null>;
  nets: Net[];
  isNew: boolean;
  onOpenPanel: (panel: Panel, opener: HTMLElement) => void;
}) {
  const router = useRouter();
  const { reload: reloadGroups } = useGroups();
  const { group, change, refresh, refreshing } = useGroup();
  const { id: groupId, canEdit, members } = group;
  const { you } = useYou();
  const yours = nets.find((n) => n.memberId === you);
  const holds = heldNote(group.expenses);

  return (
    <header className="relative flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex shrink-0 items-start gap-1">
          <h1
            id="group-name"
            tabIndex={-1}
            className="min-w-0 text-2xl font-semibold tracking-tight break-words outline-none md:mr-1 md:text-3xl"
          >
            {group.name}
          </h1>
          <div className="flex shrink-0 items-center gap-0.5">
            {canEdit && (
              <NameDialog
                title="Rename group"
                label="Group name"
                submitLabel="Save"
                savedNotice="Group renamed"
                initialName={group.name}
                action={(name) => change(() => renameGroup(groupId, name))}
                trigger={<Button variant="ghost" size="icon-sm" className="-mt-1.5 text-muted-foreground md:mt-1 md:pointer-coarse:-mt-1" aria-label="Rename group" />}
              >
                <PencilIcon />
              </NameDialog>
            )}
            {group.canDelete && (
              <DeleteDialog
                title={`Delete ${group.name}?`}
                description="This moves the group's Google Sheet to your Drive trash, for everyone in the group. You can restore it from there for 30 days."
                action={async () => {
                  await deleteGroup(groupId);
                  await reloadGroups(); // or the list would still show it
                  await leaveDialogs();
                  router.push("/");
                  notify("Group moved to your Drive trash");
                }}
                trigger={<Button variant="ghost" size="icon-sm" className="-mt-1.5 text-muted-foreground md:mt-1 md:pointer-coarse:-mt-1" aria-label="Delete group" />}
              >
                <Trash2Icon />
              </DeleteDialog>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              className="-mt-1.5 text-muted-foreground md:mt-1 md:pointer-coarse:-mt-1"
              disabled={refreshing}
              aria-label="Refresh"
              onClick={() => void refresh()}
            >
              {refreshing ? <Spinner /> : <RefreshCwIcon />}
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          {!isNew && yours !== undefined && (
            <>
              {yours.cents === 0 ? (
                <p className="text-2xl font-semibold">You are even</p>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">{yours.cents < 0 ? "You owe" : "You are owed"}</p>
                  <p className={cn("text-4xl font-semibold tabular-nums tracking-tight", yours.cents > 0 && "text-positive")}>
                    {formatCents(Math.abs(yours.cents))}
                  </p>
                </>
              )}
              {holds && <p className="text-sm text-muted-foreground">{holds}</p>}
            </>
          )}
          {!isNew && yours === undefined && (
            <p className="text-lg text-muted-foreground">{describeStanding(group, nets, you)}</p>
          )}
          {isNew && you === null && members.length > 0 && (
            <p className="text-lg text-muted-foreground">{describeStanding(group, nets, you)}</p>
          )}
        </div>
        {!isNew && (
          <Button
            {...tourTarget("recap")}
            variant="outline"
            className="h-9 self-start"
            onClick={(e) => onOpenPanel("recap", e.currentTarget)}
          >
            <ChartColumnIcon data-icon="inline-start" />
            Recap
          </Button>
        )}
        <div ref={sentinelRef} className="pointer-events-none absolute right-0 bottom-0 left-0 h-12" aria-hidden="true" />
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 max-md:hidden">
        <Button
          {...tourTarget(shareTarget(group))}
          variant="outline"
          size="default"
          className="h-9"
          onClick={(e) => onOpenPanel("share", e.currentTarget)}
        >
          <UserPlusIcon data-icon="inline-start" />
          {canEdit ? "Share" : "Sheet"}
        </Button>
        {!isNew && (
          <Button
            {...tourTarget("people")}
            variant="outline"
            size="default"
            className="h-9"
            onClick={(e) => onOpenPanel("people", e.currentTarget)}
          >
            <UsersIcon data-icon="inline-start" />
            People
          </Button>
        )}
        {canEdit && members.length > 0 && (
          <ExpenseDialog trigger={<Button {...tourTarget("add-expense")} size="default" className="h-9" />}>
            <PlusIcon data-icon="inline-start" />
            Add expense
          </ExpenseDialog>
        )}
      </div>
    </header>
  );
}

export function CompactGroupHeader({
  sentinelRef,
  nets,
  isNew,
  inExpenses,
  onOpenPanel,
}: {
  sentinelRef: RefObject<HTMLDivElement | null>;
  nets: Net[];
  isNew: boolean;
  inExpenses: boolean;
  onOpenPanel: (panel: Panel, opener: HTMLElement) => void;
}) {
  const { group } = useGroup();
  const { you } = useYou();
  const { canEdit, members } = group;
  const show = useScrolledPast(sentinelRef);

  return (
    <div
      inert={!show ? true : undefined}
      className={cn(
        "fixed top-0 right-0 left-0 z-20 h-14 border-b bg-background transition-[opacity,transform,visibility] duration-150 motion-reduce:transition-none md:left-[4.75rem] lg:left-60 min-[112.5rem]:left-68 folded:left-16",
        show ? "visible opacity-100 translate-y-0" : "invisible -translate-y-2 opacity-0",
      )}
    >
      <div className="mx-auto flex h-full max-w-[76rem] min-[112.5rem]:max-w-[86rem] items-center gap-3 px-4 md:px-8 lg:px-10">
        <Link
          href="/"
          className="-ml-3 flex size-11 min-w-11 shrink-0 items-center justify-center md:hidden"
          aria-label="All groups"
        >
          <ArrowLeftIcon className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{group.name}</p>
          <p className="truncate text-xs text-muted-foreground tabular-nums">{describeStanding(group, nets, you, true)}</p>
        </div>
        <nav aria-label="On this page" className="hidden items-center gap-1 md:flex">
          <GroupNav variant="compact" isNew={isNew} inExpenses={inExpenses} onOpenPanel={onOpenPanel} />
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <Button
            variant="outline"
            size="default"
            className="h-9 pointer-coarse:min-w-11"
            aria-label={canEdit ? "Share" : "Sheet"}
            onClick={(e) => onOpenPanel("share", e.currentTarget)}
          >
            <UserPlusIcon data-icon="inline-start" />
            <span className="max-lg:sr-only">{canEdit ? "Share" : "Sheet"}</span>
          </Button>
          {canEdit && members.length > 0 && (
            <ExpenseDialog trigger={<Button size="default" className="h-9" />}>
              <PlusIcon data-icon="inline-start" />
              Add expense
            </ExpenseDialog>
          )}
        </div>
      </div>
    </div>
  );
}
