"use client";

import { createContext, type ReactNode, useContext, useEffect } from "react";
import { useRemote } from "@/components/use-remote";
import { listGroups, type GroupSummary } from "@/lib/store";

type GroupsValue = ReturnType<typeof useRemote<GroupSummary[]>>;

export const GroupsContext = createContext<GroupsValue | null>(null);

export function GroupsProvider({ children }: { children: ReactNode }) {
  const value = useRemote(listGroups);
  return <GroupsContext value={value}>{children}</GroupsContext>;
}

export function useGroups(): GroupsValue {
  const value = useContext(GroupsContext);
  if (!value) throw new Error("useGroups needs GroupsProvider");
  return value;
}

/** Home and the rail share one list; opening home again should show new groups and fresh standings. */
export function useReloadGroupsOnHome() {
  const { data, reload } = useGroups();
  useEffect(() => {
    if (data) void reload();
    // Only on mount: if the provider already had groups, refresh standings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}