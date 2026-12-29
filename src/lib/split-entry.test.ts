import { describe, expect, it } from "vitest";
import { type Person, remaining, shareRest, startSplit } from "./split-entry";

const person = (name: string, rest: Partial<Person> = {}): Person => ({
  memberId: name,
  name,
  included: true,
  value: "",
  typed: false,
  ...rest,
});
const values = (people: Person[]) => people.map((p) => p.value);
const three = [person("Ana"), person("Ben"), person("Chloe")];

describe("filling in a split", () => {
  it("starts equal and adds up to the cent", () => {
    expect(values(startSplit("exact", three, "100"))).toEqual(["33.34", "33.33", "33.33"]);
    expect(values(startSplit("percent", three, ""))).toEqual(["33.34", "33.33", "33.33"]);
    expect(values(startSplit("shares", three, "100"))).toEqual(["1", "1", "1"]);
  });

  it("gives the others what one person's amount leaves, so nobody has to do the sum", () => {
    const people = [person("Ana", { value: "40", typed: true }), person("Ben"), person("Chloe")];
    const next = shareRest("exact", people, "86.41");
    expect(values(next)).toEqual(["40", "23.21", "23.20"]);
    expect(remaining("exact", next, "86.41")).toEqual({ text: "Everything is assigned.", done: true });
  });

  it("never changes what someone typed, and says how far off it is", () => {
    const typed = [person("Ana", { value: "70", typed: true }), person("Ben", { value: "50", typed: true })];
    expect(shareRest("exact", typed, "100")).toEqual(typed);
    expect(remaining("exact", typed, "100")).toEqual({ text: "$20.00 too much.", done: false });
    expect(remaining("percent", [typed[0]], "")).toEqual({ text: "30.00% left to assign.", done: false });
  });

  it("leaves the others blank when nothing is left, because zero is not a split value", () => {
    const people = [person("Ana", { value: "100", typed: true }), person("Ben", { value: "50.00" })];
    expect(values(shareRest("exact", people, "100"))).toEqual(["100", ""]);
  });

  it("keeps people who aren't taking part out of it", () => {
    const people = [person("Ana"), person("Ben", { included: false }), person("Chloe")];
    expect(values(startSplit("exact", people, "10"))).toEqual(["5.00", "", "5.00"]);
  });

  it("waits for a total before filling in amounts", () => {
    expect(values(startSplit("exact", three, ""))).toEqual(["", "", ""]);
    expect(remaining("exact", three, "")).toBeNull();
  });
});
