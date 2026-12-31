import { AppError, GoogleError } from "./errors";
import type { Group } from "./store";

/**
 * Saves a change to what is in a group, or to its name. Resolves to the group as it is afterwards, or null when
 * it was saved but couldn't be loaded again. Someone who can only view gets nothing sent to Google.
 */
export async function changeGroup(
  group: Group,
  save: () => Promise<void>,
  reload: () => Promise<Group | null>,
  /** Google refused, and the form may be gone: they can only view the group now, or can't load it at all. */
  onLostAccess: (now: "view" | "unknown") => void,
): Promise<Group | null> {
  if (!group.canEdit) throw new AppError("You can only view this group.");
  try {
    await save();
  } catch (error) {
    if (error instanceof GoogleError && (error.kind === "forbidden" || error.kind === "no-access")) {
      const fresh = await reload();
      if (!fresh?.canEdit) onLostAccess(fresh ? "view" : "unknown");
    }
    throw error;
  }
  return reload();
}
