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
    const onLostAccess = vi.fn();
    await expect(changeGroup(group(true), refused, reload, onLostAccess)).rejects.toThrow("No");
    expect(reload).toHaveBeenCalledOnce();
    expect(onLostAccess).toHaveBeenCalledExactlyOnceWith("view");
  });

  // The page then offers to open a shared group, which says nothing about the save.
  it("still says so when they were removed and the group can't be loaded", async () => {
    const onLostAccess = vi.fn();
    await expect(changeGroup(group(true), refused, async () => null, onLostAccess)).rejects.toThrow("No");
    expect(onLostAccess).toHaveBeenCalledExactlyOnceWith("unknown");
  });

  it("doesn't call someone a viewer because one save was refused", async () => {
    const onLostAccess = vi.fn();
    await expect(changeGroup(group(true), refused, async () => group(true), onLostAccess)).rejects.toThrow("No");
    expect(onLostAccess).not.toHaveBeenCalled();
  });
});
