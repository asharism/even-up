import { describe, expect, it } from "vitest";
import { tourSteps } from "./tour";

const words = (viewer: boolean) =>
  tourSteps(viewer)
    .flatMap((s) => [s.title, s.text, ...(s.points ?? []).flatMap((p) => [p.term, p.text])])
    .join("\n");

describe("the tour", () => {
  it.each([
    "Add expense", "People", "Equally", "Amounts", "Percent", "Shares", "Settle up", "Record", "Put on hold",
    "Can edit", "Can view", "Google Sheet", "not in the Sheet",
  ])("covers %s", (feature) => {
    expect(words(false)).toContain(feature);
  });

  it("explains everything a viewer sees", () => {
    for (const seen of ["viewer", "split", "Balances", "Settle up", "On hold", "Google Sheet"]) {
      expect(words(true)).toContain(seen);
    }
  });

  // Viewers have none of these controls, and Google would refuse the change.
  it("never tells a viewer to do something they can't", () => {
    expect(words(true)).not.toMatch(/\b(add|record|put|share this|enter|untick|type|press|invite|delete|edit)\b/i);
  });
});
