"use client";

import { createContext, useContext } from "react";
import type { AppError } from "@/lib/errors";
import type { Group } from "@/lib/store";

type GroupContextValue = {
  group: Group;
  /** Google's ID for the signed-in account; null if it couldn't be looked up. */
  account: string | null;
  /** Saves something, then reloads the group. Rejects only if the save failed. */
  change: (save: () => Promise<void>) => Promise<void>;
  refresh: () => Promise<unknown>;
  refreshing: boolean;
  /** Why the last refresh failed; the group shown is then an older copy. */
  refreshError: AppError | null;
  balancesTabFailed: boolean;
};

export const GroupContext = createContext<GroupContextValue | null>(null);

export function useGroup(): GroupContextValue {
  const value = useContext(GroupContext);
  if (!value) throw new Error("useGroup needs a GroupContext");
  return value;
}
