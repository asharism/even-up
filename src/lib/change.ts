import { AppError, GoogleError } from "./errors";
import type { Group } from "./store";

/**
 * Every change to a group goes through here. Resolves to the group as it is afterwards, or null when
 * it was saved but couldn't be loaded again. Someone who can only view gets nothing sent to Google.
 */
export async function changeGroup(
  group: Group,
  save: () => Promise<void>,
  reload: () => Promise<Group | null>,
  /** Google refused because this person can only view the group now. */
  onViewOnly: () => void,
): Promise<Group | null> {
  if (!group.canEdit) throw new AppError("You can only view this group.");
  try {
    await save();
  } catch (error) {
    if (error instanceof GoogleError && (error.kind === "forbidden" || error.kind === "no-access")) {
      if ((await reload())?.canEdit === false) onViewOnly();
    }
    throw error;
  }
  return reload();
}
