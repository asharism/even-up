import { describe, expect, it } from "vitest";
import { buildRecap } from "./recap";
import { currentFile, drawImage, imageContent, imageText } from "./recap-image";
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
const recap = (canEdit = true, expenses = group.expenses) =>
  buildRecap({ ...group, expenses, canEdit }, "ana", "this-year", "2026-06-15");

/** Every piece of text that reaches the picture. */
function drawn(choices: { myShare: boolean; biggest: boolean }, canEdit = true, name = "Lake cabin", content = imageContent(name, recap(canEdit), choices)!) {
  const texts: string[] = [];
  const pen = {
    fillStyle: "", font: "", textAlign: "left" as CanvasTextAlign,
    fillRect: () => {}, beginPath: () => {}, roundRect: () => {}, fill: () => {},
    // About as wide as the real font: 0.6 of its size for each character.
    measureText(text: string) {
      return { width: text.length * 0.6 * Number(/ (\d+)px/.exec(this.font)![1]) } as TextMetrics;
    },
    fillText(text: string) {
      texts.push(text);
      expect(this.measureText(text).width).toBeLessThanOrEqual(904); // between the margins
    },
  };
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
    expect(shown).toMatch(/^The very long.*…$/);
  });

  // Whoever gets the picture would otherwise take the total as complete.
  it("says when expenses on hold in the period are left out, and only then", () => {
    const held = (date: string) => ({ ...expense(date, "Secret boat", 77700, 100), onHold: true });
    const texts = (...more: Expense[]) =>
      drawn(off, true, "", imageContent("Lake cabin", recap(true, [...group.expenses, ...more]), off)!);
    const line = "Not counting 1 expense on hold";
    expect(texts(held("2026-04-01"))).toEqual([...standard.slice(0, 5), line, standard[5]]);
    expect(texts(held("2026-04-01"), held("2026-04-02"))).toContain("Not counting 2 expenses on hold");
    expect(texts(held("2025-04-01"))).toEqual(standard); // another year
  });

  it("never cuts off an amount, however long", () => {
    const content = { ...imageContent("x", recap(), { myShare: false, biggest: true })!, total: "$1,888,888,888.88" };
    content.biggest = [{ description: "A very long description of something big", amount: "$99,999,999.99" }];
    const texts = drawn(off, true, "x", content);
    expect(texts).toContain("$1,888,888,888.88");
    expect(texts).toContain("$99,999,999.99");
  });

  it("isn't sent when it was made before a switch was turned off", () => {
    expect(currentFile({ content: "with my share", file: "old" }, "without")).toBeNull();
    expect(currentFile({ content: "without", file: "new" }, "without")).toBe("new");
  });

  it("isn't there when there is too little for a recap", () => {
    expect(imageContent("x", { label: "2026", notes: [], held: 0, cards: [] }, off)).toBeNull();
  });
});
