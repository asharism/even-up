import { describe, expect, it } from "vitest";
import { buildRecap } from "./recap";
import { drawImage, imageContent, imageText } from "./recap-image";
import type { Expense } from "./store";

const expense = (date: string, description: string, amountCents: number, yours: number): Expense => ({
  id: description,
  version: 1,
  date,
  description,
  amountCents,
  payerId: "bo",
  splitType: "exact",
  splits: [
    { memberId: "ana", amountCents: yours, value: yours },
    { memberId: "bo", amountCents: amountCents - yours, value: amountCents - yours },
  ],
  onHold: false,
});
const group = {
  members: [{ id: "ana", version: 1, name: "Ana" }, { id: "bo", version: 1, name: "Bo" }],
  expenses: [expense("2026-09-05", "Cabin", 90000, 12345), expense("2026-05-02", "Fuel", 5000, 678), expense("2026-01-03", "Snacks", 1000, 91)],
  payments: [{ id: "p", version: 1, date: "2026-02-01", fromId: "bo", toId: "ana", amountCents: 4321 }],
  badRows: [],
};
const recap = (canEdit = true) => buildRecap({ ...group, canEdit }, "ana", "this-year", "2026-06-15");

/** Every piece of text that reaches the picture. */
function drawn(choices: { myShare: boolean; biggest: boolean }, canEdit = true, name = "Lake cabin") {
  const texts: string[] = [];
  const pen = {
    fillStyle: "", font: "", textAlign: "left" as CanvasTextAlign,
    fillRect: () => {}, beginPath: () => {}, roundRect: () => {}, fill: () => {},
    measureText: (text: string) => ({ width: text.length * 20 }) as TextMetrics,
    fillText: (text: string) => void texts.push(text),
  };
  const content = imageContent(name, recap(canEdit), choices)!;
  drawImage(pen, content, "Geist");
  expect(imageText(content)).toContain(content.total); // what a screen reader gets is the same content
  return texts;
}
const off = { myShare: false, biggest: false };
const standard = ["Even Up", "Lake cabin", "2026", "$960.00", "across 3 expenses", "Busiest month: September 2026"];

describe("the picture of a recap", () => {
  it("has nothing but the basics until more is chosen", () => {
    expect(drawn(off)).toEqual(standard);
  });

  it("adds only what was switched on", () => {
    expect(drawn({ ...off, myShare: true })).toEqual([...standard, "My share: $131.14"]);
    // Without the sender's part of each, which would give away their share.
    expect(drawn({ ...off, biggest: true })).toEqual([
      ...standard, "Biggest expenses", "Cabin", "$900.00", "Fuel", "$50.00", "Snacks", "$10.00",
    ]);
  });

  it("has no share for a viewer, even if asked", () => {
    expect(drawn({ myShare: true, biggest: false }, false)).toEqual(standard);
  });

  // Balances, payments and names are in the recap's group, so this is what keeps them out.
  it("never has people, payments or balances", () => {
    const all = drawn({ myShare: true, biggest: true }).join("\n");
    expect(all).not.toMatch(/Ana|Bo|43\.21|owe|paid/);
  });

  it("shortens a long name instead of running off the edge", () => {
    const name = "The very long name of a trip that goes on and on for ever";
    const shown = drawn(off, true, name)[1];
    expect(shown.length * 20).toBeLessThanOrEqual(1080);
    expect(shown).toMatch(/^The very long.*…$/);
  });

  it("isn't there when there is too little for a recap", () => {
    expect(imageContent("x", { label: "2026", notes: [], cards: [] }, off)).toBeNull();
  });
});
