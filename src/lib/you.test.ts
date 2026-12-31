import { afterEach, describe, expect, it, vi } from "vitest";
import { recall, remember } from "./device";
import { defaultPayer, defaultPayment, describeStanding, heldNote, object, pays, SKIPPED, subject, whoIsYou, yourBalance, youKey } from "./you";

const members = ["ana", "bo", "cy"].map((id) => ({ id, version: 1, name: id[0].toUpperCase() + id.slice(1) }));
const badMember = { tab: "Members", row: 3, reason: "the name is missing" };
const nets = (ana: number, bo: number, cy: number) => [
  { memberId: "ana", cents: ana },
  { memberId: "bo", cents: bo },
  { memberId: "cy", cents: cy },
];

describe("which person is you", () => {
  it("asks until there is an answer, but not before there is anyone to choose", () => {
    expect(whoIsYou(null, { members, badRows: [] })).toEqual({ you: null, ask: true });
    expect(whoIsYou(null, { members: [], badRows: [] })).toEqual({ you: null, ask: false });
    expect(whoIsYou("bo", { members, badRows: [] })).toEqual({ you: "bo", ask: false });
  });

  it("doesn't ask again after being skipped", () => {
    expect(whoIsYou(SKIPPED, { members, badRows: [] })).toEqual({ you: null, ask: false });
  });

  it("forgets someone who was removed and asks again", () => {
    expect(whoIsYou("removed", { members, badRows: [] })).toEqual({ you: null, ask: true });
  });

  it("waits, rather than asks, while the row of the person chosen may only be broken", () => {
    expect(whoIsYou("dev", { members, badRows: [badMember] })).toEqual({ you: null, ask: false });
  });

  it("treats someone who can only view as nobody, and never asks, even with a remembered answer", () => {
    expect(whoIsYou(null, { members, badRows: [] }, false)).toEqual({ you: null, ask: false });
    expect(whoIsYou("bo", { members, badRows: [] }, false)).toEqual({ you: null, ask: false });
    expect(whoIsYou(SKIPPED, { members, badRows: [] }, false)).toEqual({ you: null, ask: false });
  });

  it("keeps groups and accounts apart, so two people sharing a device don't mix", () => {
    const keys = [youKey("a1", "g1"), youKey("a2", "g1"), youKey("a1", "g2")];
    expect(new Set(keys).size).toBe(3);
  });
});

describe("remembering on the device", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("still takes an answer when the browser blocks storage, or the question would never go away", () => {
    const blocked = () => {
      throw new Error("SecurityError");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
    remember("you:a:g", "ana");
    expect(recall("you:a:g")).toBe("ana");
  });
});

describe("defaults", () => {
  it("you pay first, then whoever paid last, then the first person", () => {
    expect(defaultPayer(members, "cy", "bo")).toBe("cy");
    expect(defaultPayer(members, null, "bo")).toBe("bo");
    expect(defaultPayer(members, null, "removed")).toBe("ana");
  });

  it("a payment goes from you to whoever you owe", () => {
    expect(defaultPayment(nets(500, -200, -300), "bo")).toEqual({ fromId: "bo", toId: "ana" });
  });

  it("someone else pays when you are the one owed", () => {
    expect(defaultPayment(nets(500, -200, -300), "ana")).toEqual({ fromId: "cy", toId: "ana" });
  });

  it("never has anyone paying themselves", () => {
    expect(defaultPayment(nets(0, 0, 0), "ana")).toEqual({ fromId: "ana", toId: "bo" });
    expect(defaultPayment(nets(0, 0, 0), "bo")).toEqual({ fromId: "bo", toId: "ana" });
    expect(defaultPayment(nets(0, 0, 0), null)).toEqual({ fromId: "ana", toId: "bo" });
  });
});

describe("wording", () => {
  it("agrees with who is speaking", () => {
    const people = { names: new Map(members.map((m) => [m.id, m.name])), you: "bo" };
    const sentence = (from: string, to: string) => `${subject(people, from)} ${pays(people, from)} ${object(people, to)}`;
    expect(sentence("bo", "ana")).toBe("You pay Ana");
    expect(sentence("ana", "bo")).toBe("Ana pays you");
    expect(sentence("ana", "cy")).toBe("Ana pays Cy");
  });

  it("says which way the money goes", () => {
    expect(yourBalance(-2500)).toBe("You owe $25.00");
    expect(yourBalance(2500)).toBe("You are owed $25.00");
    expect(yourBalance(0)).toBe("You are even");
  });

  it("in the list of groups, talks about you only when it knows you, and the whole amount you owe", () => {
    const expense = { payerId: "ana" } as never;
    const group = { members, badRows: [], expenses: [expense], payments: [] } as never;
    expect(describeStanding(group, nets(300, 200, -500), "cy")).toBe("You owe $5.00");
    expect(describeStanding(group, nets(300, -300, 0), "cy")).toBe("You are even");
    expect(describeStanding(group, nets(300, 200, -500), null)).toBe("To settle: Cy pays Ana $3.00, and 1 more payment");
  });

  it("says how much is on hold beside any balance, so the number isn't taken as complete", () => {
    const held = (amountCents: number) => ({ onHold: true, amountCents });
    const counted = { onHold: false, amountCents: 500 };
    expect(heldNote([counted])).toBeNull();
    expect(heldNote([held(4000), counted])).toBe("Not counting 1 expense on hold, $40.00");
    expect(heldNote([held(4000), counted, held(10000)])).toBe("Not counting 2 expenses on hold, $140.00 in total");

    const group = { members, badRows: [], payments: [], expenses: [held(4000), counted] } as never;
    const note = ", not counting $40.00 on hold";
    expect(describeStanding(group, nets(0, 0, 0), "bo")).toBe(`Everyone is even${note}`);
    expect(describeStanding(group, nets(300, -300, 0), "bo")).toBe(`You owe $3.00${note}`);
    expect(describeStanding(group, nets(300, -300, 0), "cy")).toBe(`You are even${note}`);
    expect(describeStanding(group, nets(300, -300, 0), null)).toBe(`To settle: Bo pays Ana $3.00${note}`);
  });

  // The header of a scrolled page is one short line beside its buttons. The amounts must survive there.
  it("fits the header that stays in view", () => {
    const group = { members, badRows: [], payments: [], expenses: [{ onHold: true, amountCents: 4000 }] } as never;
    expect(describeStanding(group, nets(300, -300, 0), "bo", true)).toBe("You owe $3.00, $40.00 on hold");
    expect(describeStanding(group, nets(300, -300, 0), null, true)).toBe("1 payment to settle, $40.00 on hold");
    expect(describeStanding(group, nets(300, 200, -500), null, true)).toBe("2 payments to settle, $40.00 on hold");
  });
});
