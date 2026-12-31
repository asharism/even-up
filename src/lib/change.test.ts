import { describe, expect, it, vi } from "vitest";
import { changeGroup } from "./change";
import { GoogleError } from "./errors";
import type { Group } from "./store";

const group = (canEdit: boolean) => ({ id: "sheet-1", canEdit }) as Group;
const refused = async () => {
  throw new GoogleError("forbidden", "No");
};

describe("changing a group", () => {
  it("never starts a save for someone who can only view", async () => {
    const save = vi.fn(async () => {});
    await expect(changeGroup(group(false), save, async () => group(false), () => {})).rejects.toThrow("only view");
    expect(save).not.toHaveBeenCalled();
  });

  // Otherwise the form and its Save button would stay, and fail again on every try.
  it("loads the group again when access was lowered while a form was open, and says so", async () => {
    const reload = vi.fn(async () => group(false));
    const onViewOnly = vi.fn();
    await expect(changeGroup(group(true), refused, reload, onViewOnly)).rejects.toThrow("No");
    expect(reload).toHaveBeenCalledOnce();
    expect(onViewOnly).toHaveBeenCalledOnce();
  });

  it("doesn't call someone a viewer because one save was refused", async () => {
    const onViewOnly = vi.fn();
    await expect(changeGroup(group(true), refused, async () => group(true), onViewOnly)).rejects.toThrow("No");
    expect(onViewOnly).not.toHaveBeenCalled();
  });
});
