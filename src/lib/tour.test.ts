import { describe, expect, it } from "vitest";
import { type Place, presentSteps, stayOn, type TargetId, tourSteps } from "./tour";

const editor: Place = { page: "group", canEdit: true, empty: false };
const viewer: Place = { page: "group", canEdit: false, empty: false };
const words = (place: Place) => tourSteps(place).map((s) => `${s.title}\n${s.text}`).join("\n");
const present = (place: Place, ...there: TargetId[]) => presentSteps(tourSteps(place), (t) => there.includes(t));
const ids = (steps: { id: string }[]) => steps.map((s) => s.id);

describe("what the tour says", () => {
  it.each([
    "the people", "Add an expense", "split equally", "amounts, percent or shares", "Settle up", "record it here",
    "Put on hold", "Can edit", "Can view", "Google Sheet", "not in the Sheet",
  ])("covers %s", (feature) => {
    expect(words(editor)).toContain(feature);
  });

  // Viewers have none of these controls, and Google would refuse the change.
  it("never tells a viewer to do something they can't", () => {
    expect(words(viewer)).not.toMatch(/\b(add|record|put|share|enter|untick|press|invite|edit|delete)\b/i);
  });

  it("says where the rest is while there is little to point at", () => {
    expect(words({ page: "home", empty: true })).toContain("press Tour again");
    expect(words({ ...editor, empty: true })).toContain("Press Tour again");
    expect(words(editor)).not.toContain("Press Tour again");
  });
});

describe("which steps are shown", () => {
  it("leaves out what isn't on the page", () => {
    expect(ids(present(editor, "sheet-link", "balances"))).toEqual(["balances", "sheet"]);
  });

  // Telling someone to invite people makes no sense when Google won't let them.
  it("explains the link instead of inviting when there is no invite form", () => {
    expect(ids(present(editor, "share-role", "share-link"))).toEqual(["share"]);
    expect(ids(present(editor, "share-link"))).toEqual(["link"]);
  });

  it("goes to the nearest step when the current one disappears", () => {
    const all = tourSteps(editor);
    const left = presentSteps(all, (t) => ["balances", "add-expense", "share-role"].includes(t));
    expect(stayOn(all, left, "add-expense")?.id).toBe("add-expense");
    expect(stayOn(all, left, "settle")?.id).toBe("add-expense");
    expect(stayOn(all, left, "sheet")?.id).toBe("share");
    expect(stayOn(all, [], "sheet")).toBeUndefined();
  });

  it("starts at the beginning, also when the steps change to a viewer's", () => {
    const left = present(viewer, "view-only", "balances");
    expect(stayOn(tourSteps(viewer), left, "")?.id).toBe("viewer");
    expect(stayOn(tourSteps(viewer), left, "people")?.id).toBe("viewer");
  });
});
