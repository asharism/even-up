"use client";

import { ArrowLeftIcon, EyeIcon, LayoutGridIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { type ReactNode } from "react";
import { AccountMenu } from "@/components/account-menu";
import { EvenUpLogo } from "@/components/logo";
import { NewGroupButton } from "@/components/new-group-button";
import { TourButton } from "@/components/tour";
import { useAuthStatus } from "@/components/sign-in";
import { useGroups } from "@/components/use-groups";
import { Button } from "@/components/ui/button";

type Props = {
  /** In-group links for the slim rail (md) and nested under the open group at lg. */
  groupNav?: ReactNode;
  bar?: ReactNode;
  back?: boolean;
  showGroups?: boolean;
  groupId?: string;
  groupName?: string;
  groupCanEdit?: boolean;
  children: ReactNode;
};

export function AppFrame({
  groupNav,
  bar,
  back,
  showGroups = true,
  groupId: currentId,
  groupName,
  groupCanEdit = true,
  children,
}: Props) {
  const signedIn = useAuthStatus() !== "signed-out";
  const { data: groups } = useGroups();

  const max = 8;
  let railGroups = groups?.slice(0, max) ?? [];
  if (currentId && groupName && !railGroups.some((g) => g.id === currentId)) {
    railGroups = [{ id: currentId, name: groupName, canEdit: groupCanEdit, shared: true }, ...railGroups].slice(0, max);
  } else if (currentId) {
    const current = groups?.find((g) => g.id === currentId);
    if (current && !railGroups.some((g) => g.id === current.id)) {
      railGroups = [...railGroups.slice(0, max - 1), current];
    }
  }

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[4.75rem_minmax(0,1fr)] lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-sidebar md:flex">
        <div className="flex h-14 items-center p-2 lg:px-3">
          <EvenUpLogo showWord={false} className="mx-auto justify-center lg:hidden" />
          <EvenUpLogo className="hidden px-1 lg:flex" />
        </div>
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
          {signedIn && groupNav && (
            <nav aria-label="This group" className="flex flex-col gap-0.5 lg:hidden">
              <Link
                href="/"
                className="flex flex-col items-center justify-center gap-0.5 rounded-md px-1 py-2 text-[11px] font-medium outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring pointer-coarse:min-h-11"
                aria-label="Groups"
              >
                <LayoutGridIcon className="size-5" aria-hidden="true" />
                Groups
              </Link>
              <p className="mx-1 border-t" />
              {groupNav}
            </nav>
          )}
          {signedIn && (
            <nav aria-label="Groups" className="hidden flex-col gap-1 lg:flex">
              {showGroups ? (
                <>
                  <div className="flex items-center justify-between gap-1 px-2 py-1">
                    <span className="text-xs font-medium text-muted-foreground">Groups</span>
                    <NewGroupButton
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                          aria-label="New group"
                        />
                      }
                    >
                      <PlusIcon />
                    </NewGroupButton>
                  </div>
                  <Link
                    href="/"
                    className="rounded-md px-2 py-1.5 text-sm outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring"
                    aria-current={!currentId ? "page" : undefined}
                  >
                    All groups
                  </Link>
                  <ul className="flex flex-col gap-0.5">
                    {railGroups.map((g) => (
                      <li key={g.id}>
                        {g.id === currentId ? (
                          <div className="flex flex-col gap-0.5">
                            <span
                              aria-current="page"
                              className="flex min-h-9 items-center gap-2 rounded-md bg-sidebar-accent px-2 py-1 text-sm font-medium"
                            >
                              <span className="min-w-0 flex-1 truncate">{g.name}</span>
                              {!g.canEdit && (
                                <>
                                  <EyeIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                                  <span className="sr-only">View only</span>
                                </>
                              )}
                            </span>
                            {groupNav && (
                              <div className="flex flex-col gap-0.5 pb-1">{groupNav}</div>
                            )}
                          </div>
                        ) : (
                          <Link
                            href={`/group?id=${g.id}`}
                            className="flex min-h-9 items-center gap-2 rounded-md px-2 py-1 text-sm outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring pointer-coarse:min-h-11"
                          >
                            <span className="min-w-0 flex-1 truncate">{g.name}</span>
                            {!g.canEdit && (
                              <>
                                <EyeIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                                <span className="sr-only">View only</span>
                              </>
                            )}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <Link
                  href="/"
                  className="rounded-md px-2 py-1.5 text-sm outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring"
                  aria-current="page"
                >
                  All groups
                </Link>
              )}
            </nav>
          )}
        </div>
        <div className="mt-auto flex flex-col gap-1 border-t p-2 max-lg:items-center">
          <TourButton variant="rail" />
          <AccountMenu variant="rail" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <div className="flex min-h-11 items-center justify-between px-4 md:hidden">
          {back ? (
            <Link
              href="/"
              className="flex min-h-11 items-center gap-1 text-sm font-medium text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              <ArrowLeftIcon className="size-5 shrink-0" aria-hidden="true" />
              Groups
            </Link>
          ) : (
            <EvenUpLogo showWord />
          )}
          <div className="flex items-center gap-1">
            <TourButton variant="phone" />
            <AccountMenu />
          </div>
        </div>
        <main className="mx-auto flex w-full max-w-[76rem] flex-col gap-8 px-4 py-6 max-md:pb-28 md:px-8 md:py-8 lg:px-10">
          {children}
        </main>
        {bar && (
          <nav aria-label="This group" className="fixed inset-x-0 bottom-0 z-30 border-t bg-background p-1 md:hidden">
            {bar}
          </nav>
        )}
      </div>
    </div>
  );
}