"use client";

import { ArrowLeftIcon, EyeIcon, LayoutGridIcon, PanelLeftIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useSyncExternalStore } from "react";
import { EvenUpLogo } from "@/components/logo";
import { NewGroupButton } from "@/components/new-group-button";
import { RailTip } from "@/components/rail-tip";
import { SettingsMenu } from "@/components/settings-menu";
import { TourButton } from "@/components/tour";
import { forgetPlace } from "@/components/use-keep-place";
import { useAuthStatus } from "@/components/sign-in";
import { useGroups } from "@/components/use-groups";
import { Button } from "@/components/ui/button";
import { onRemember } from "@/lib/device";
import { initials, railOpen, setRail } from "@/lib/rail";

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
    <div className="min-h-dvh md:grid md:grid-cols-[4.75rem_minmax(0,1fr)] lg:grid-cols-[15rem_minmax(0,1fr)] min-[112.5rem]:grid-cols-[17rem_minmax(0,1fr)] folded:grid-cols-[4rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-sidebar md:flex">
        <div className="flex h-14 shrink-0 items-center p-2 lg:justify-between lg:px-3 folded:h-auto folded:flex-col folded:gap-2 folded:pt-4">
          <EvenUpLogo showWord={false} className="mx-auto justify-center lg:hidden folded:flex pointer-coarse:min-w-11" />
          <EvenUpLogo className="hidden px-1 lg:flex folded:hidden" />
          <RailToggle />
        </div>
        <div className="relative flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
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
              <hr className="mx-1" />
              {groupNav}
            </nav>
          )}
          {signedIn && (
            <nav aria-label="Groups" className="hidden flex-col gap-1 lg:flex">
              {showGroups ? (
                <>
                  <div className="flex items-center justify-between gap-1 px-2 py-1 folded:justify-center folded:px-0">
                    <span className="text-xs font-medium text-muted-foreground folded:sr-only">Groups</span>
                    <NewGroupButton
                      trigger={
                        <RailTip
                          label="New group"
                          render={
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                              aria-label="New group"
                            />
                          }
                        />
                      }
                    >
                      <PlusIcon />
                    </NewGroupButton>
                  </div>
                  <AllGroups current={!currentId} />
                  <ul className="flex flex-col gap-0.5">
                    {railGroups.map((g) => (
                      <li key={g.id}>
                        {g.id === currentId ? (
                          <div className="flex flex-col gap-0.5">
                            <RailTip
                              label={tipFor(g)}
                              render={
                                <span
                                  aria-current="page"
                                  className="flex min-h-9 items-center gap-2 rounded-md bg-sidebar-accent px-2 py-1 text-sm font-medium folded:justify-center folded:px-0"
                                />
                              }
                            >
                              <GroupRow group={g} />
                            </RailTip>
                            {groupNav && (
                              <div className="flex flex-col gap-0.5 pb-1">{groupNav}</div>
                            )}
                          </div>
                        ) : (
                          <RailTip
                            label={tipFor(g)}
                            render={
                              <Link
                                href={`/group?id=${g.id}`}
                                onClick={() => forgetPlace(g.id)}
                                className="flex min-h-9 items-center gap-2 rounded-md px-2 py-1 text-sm outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring pointer-coarse:min-h-11 folded:justify-center folded:px-0"
                              />
                            }
                          >
                            <GroupRow group={g} />
                          </RailTip>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <AllGroups current />
              )}
            </nav>
          )}
        </div>
        <div className="mt-auto flex flex-col gap-1 border-t p-2 max-lg:items-center">
          <TourButton variant="rail" />
          <SettingsMenu variant="rail" />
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
            <SettingsMenu />
          </div>
        </div>
        <main className="mx-auto flex w-full max-w-[76rem] min-[112.5rem]:max-w-[86rem] flex-col gap-8 px-4 py-6 max-md:pb-28 md:px-8 md:py-8 lg:px-10">
          {children}
        </main>
        {bar && (
          <nav data-fixed aria-label="This group" className="fixed inset-x-0 bottom-0 z-30 border-t bg-background p-1 md:hidden">
            {bar}
          </nav>
        )}
      </div>
    </div>
  );
}

function RailToggle() {
  const open = useSyncExternalStore(onRemember, railOpen, () => false);
  return (
    <RailTip
      label="Expand sidebar"
      render={
        <Button
          variant="ghost"
          size="icon"
          className="hidden lg:inline-flex"
          aria-label="Sidebar"
          aria-expanded={open}
          onClick={() => setRail(!open)}
        />
      }
    >
      <PanelLeftIcon className="size-5" />
    </RailTip>
  );
}

function AllGroups({ current }: { current: boolean }) {
  return (
    <RailTip
      label="All groups"
      render={
        <Link
          href="/"
          className="flex items-center rounded-md px-2 py-1.5 text-sm outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring pointer-coarse:min-h-11 folded:min-h-9 folded:justify-center folded:px-0"
          aria-current={current ? "page" : undefined}
        />
      }
    >
      <LayoutGridIcon className="hidden size-5 folded:block" aria-hidden="true" />
      <span className="folded:sr-only">All groups</span>
    </RailTip>
  );
}

const tipFor = (group: { name: string; canEdit: boolean }) => (group.canEdit ? group.name : `${group.name}, view only`);

function GroupRow({ group }: { group: { name: string; canEdit: boolean } }) {
  return (
    <>
      <span aria-hidden="true" className="hidden text-xs font-semibold folded:block">
        {initials(group.name)}
      </span>
      <span className="min-w-0 flex-1 truncate folded:sr-only">{group.name}</span>
      {!group.canEdit && (
        <>
          <EyeIcon className="size-3.5 shrink-0 text-muted-foreground folded:hidden" aria-hidden="true" />
          <span className="sr-only">View only</span>
        </>
      )}
    </>
  );
}
