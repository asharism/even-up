import { describe, expect, it } from "vitest";
import type { Cell } from "./google/api";
import {
  decodeGroup,
  expenseContent,
  HEADERS,
  memberContent,
  newSpreadsheet,
  paymentContent,
  TABS,
} from "./sheet-format";
import type { ExpenseData } from "./validation";

const ABOUT: Cell[][] = [["Schema version", 1]];
const names = new Map([["ana", "Ana"], ["bo", "Bo"]]);

const dinner: ExpenseData = {
  description: "Dinner",
  amountCents: 10001,
  date: "2026-12-28",
  payerId: "ana",
  splitType: "percent",
  splits: [
    { memberId: "ana", amountCents: 5001, value: 5000 },
    { memberId: "bo", amountCents: 5000, value: 5000 },
  ],
};
const payment = { fromId: "bo", toId: "ana", amountCents: 500, date: "2026-12-28" };

const memberRows: Cell[][] = [
  ["ana", 1, false, ...memberContent("Ana")],
  ["bo", 3, false, ...memberContent("Bo")],
];
const dinnerRow = (): Cell[] => ["e1", 2, false, ...expenseContent(dinner, names)];
const paymentRow = (): Cell[] => ["p1", 1, false, ...paymentContent(payment, names)];

const decode = (expenses: Cell[][] = [], payments: Cell[][] = [], members = memberRows) =>
  decodeGroup([
    ABOUT,
    [HEADERS.members, ...members],
    [HEADERS.expenses, ...expenses],
    [HEADERS.payments, ...payments],
  ]);

/** The dinner row with one column replaced. */
const dinnerWith = (header: string, value: Cell) => {
  const row = dinnerRow();
  row[HEADERS.expenses.findIndex((h) => h.startsWith(header))] = value;
  return row;
};

describe("rows", () => {
  it("come back exactly as saved, so nothing is lost between two people's screens", () => {
    const group = decode([dinnerRow()], [paymentRow()]);
    expect(group.badRows).toEqual([]);
    expect(group.members).toEqual([{ id: "ana", version: 1, name: "Ana" }, { id: "bo", version: 3, name: "Bo" }]);
    expect(group.expenses).toEqual([{ id: "e1", version: 2, ...dinner, onHold: false }]);
    expect(group.payments).toEqual([{ id: "p1", version: 1, ...payment }]);
  });

  it("fit the column headings", () => {
    expect(memberRows[0]).toHaveLength(HEADERS.members.length);
    expect(dinnerRow()).toHaveLength(HEADERS.expenses.length);
    expect(paymentRow()).toHaveLength(HEADERS.payments.length);
  });

  it("marked deleted or left blank are not mistakes", () => {
    const deleted = dinnerWith("Deleted", true);
    const group = decode([deleted, [], ["", "", ""]]);
    expect(group.expenses).toEqual([]);
    expect(group.badRows).toEqual([]);
  });
});

describe("rows changed by hand", () => {
  // Each would give wrong balances, or crash, if it were trusted.
  const cases: [string, string, Cell, RegExp][] = [
    ["an amount that no longer matches its splits", "Splits", '[["ana",5001,5000],["bo",4999,5000]]', /add up to the amount/],
    ["a fraction of a cent", "Amount (cents)", 10000.5, /whole number/],
    ["an amount typed as text", "Amount (cents)", "10001", /whole number/],
    ["an edit to the readable amount only", "Amount", 60, /don't match/],
    ["a date Sheets turned into a number", "Date", 46384, /YYYY-MM-DD/],
    ["an unknown payer", "Paid by", "zed", /Members tab/],
    ["an unknown person in the splits", "Splits", '[["ana",5001,5000],["zed",5000,5000]]', /Members tab/],
    ["one person listed twice", "Splits", '[["ana",5001,5000],["ana",5000,5000]]', /twice/],
    ["unreadable splits", "Splits", "half each", /can't be read/],
    ["percentages that aren't 100", "Splits", '[["ana",5001,5000],["bo",5000,4000]]', /100%/],
    ["an unknown split type", "Split type", "random", /split type/],
    ["no description", "Description", "", /description/],
    ["a broken version", "Version", "two", /version/],
    ["a broken deleted mark", "Deleted", "yes", /TRUE or FALSE/],
    ["a missing ID", "ID", "", /ID is missing/],
  ];
  it.each(cases)("%s: is left out and reported by tab and row", (_, header, value, reason) => {
    const good = ["e2", ...dinnerRow().slice(1)];
    const group = decode([good, dinnerWith(header, value)]);
    expect(group.expenses.map((e) => e.id)).toEqual(["e2"]);
    expect(group.badRows).toEqual([{ tab: "Expenses", row: 3, reason: expect.stringMatching(reason) }]);
  });

  it("a duplicated row counts zero times, not twice, and both copies are reported", () => {
    const group = decode([dinnerRow(), dinnerRow()]);
    expect(group.expenses).toEqual([]);
    expect(group.badRows.map((b) => b.row)).toEqual([2, 3]);
  });

  it("a broken member also takes out the expenses that depend on them, visibly", () => {
    const group = decode([dinnerRow()], [paymentRow()], [memberRows[0], ["bo", 3, false, ""]]);
    expect(group.badRows.map((b) => `${b.tab} ${b.row}`)).toEqual(["Members 3", "Expenses 2", "Payments 2"]);
  });

  it("a payment to oneself is reported", () => {
    const row = paymentRow();
    row[5] = "bo";
    expect(decode([], [row]).badRows[0].reason).toMatch(/same person/);
  });
});

describe("files that can't be read at all", () => {
  it("refuses changed headings, since every column could mean something else", () => {
    const swapped = HEADERS.expenses.toReversed();
    expect(() => decodeGroup([ABOUT, [HEADERS.members], [swapped], [HEADERS.payments]])).toThrow(/Expenses tab were changed/);
  });

  it("refuses other spreadsheets and versions it doesn't know", () => {
    expect(() => decodeGroup([[], [], [], []])).toThrow(/isn't an Even Up group/);
    expect(() => decodeGroup([[["Schema version", 3]], [HEADERS.members], [HEADERS.expenses], [HEADERS.payments]])).toThrow(
      /different version/,
    );
  });
});

describe("the hold column", () => {
  const HELD = [["Schema version", 2]];
  const decodeHeld = (row: Cell[], heading: Cell[] = ["On hold"]) =>
    decodeGroup([HELD, [HEADERS.members, ...memberRows], [[...HEADERS.expenses, ...heading], row], [HEADERS.payments]]);

  it("holds an expense only for TRUE; blank and FALSE both mean it counts", () => {
    expect(decodeHeld([...dinnerRow(), true]).expenses[0].onHold).toBe(true);
    expect(decodeHeld([...dinnerRow(), false]).expenses[0].onHold).toBe(false);
    expect(decodeHeld([...dinnerRow(), ""]).expenses[0].onHold).toBe(false);
    expect(decodeHeld(dinnerRow()).expenses[0].onHold).toBe(false); // Google leaves out blank cells at the end
  });

  it("reports anything else instead of guessing whether the money counts", () => {
    for (const value of ["TRUE", "yes", 1]) {
      const group = decodeHeld([...dinnerRow(), value]);
      expect(group.expenses).toEqual([]);
      expect(group.badRows).toEqual([{ tab: "Expenses", row: 2, reason: "On hold isn't TRUE or FALSE" }]);
    }
  });

  it("won't read a group whose hold heading is gone, or every hold would be dropped without a word", () => {
    expect(() => decodeHeld([...dinnerRow(), true], [])).toThrow(/headings in the Expenses tab were changed/);
    expect(() => decodeHeld([...dinnerRow(), true], ["Held"])).toThrow(/headings in the Expenses tab were changed/);
  });

  it("ignores notes typed there in a group without holds, so an old Sheet reads as it always did", () => {
    const group = decode([[...dinnerRow(), true], [...Array(11).fill(""), "a note"]]);
    expect(group.expenses).toMatchObject([{ id: "e1", onHold: false }]);
    expect(group.badRows).toEqual([]);
    expect(group.holdColumn).toBe("in the way");
    expect(decode([dinnerRow()]).holdColumn).toBe("missing");
  });
});

describe("a new spreadsheet", () => {
  const { sheets } = newSpreadsheet("Cabin", "https://even-up.example");
  const titles = sheets.map((s) => s.properties.title);

  it("opens on the notice, because Sheets shows the first tab", () => {
    expect(titles).toEqual(["Read me first", "Members", "Expenses", "Payments", "Balances", "About"]);
    expect(sheets.map((s) => s.properties.index)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(new Set(sheets.map((s) => s.properties.sheetId)).size).toBe(6);
  });

  it("has a notice that is hard to miss, links to the app and holds no data", () => {
    const cells = sheets[0].data[0].rowData.flatMap((r) => r.values) as {
      userEnteredValue: { stringValue: string };
      userEnteredFormat: { textFormat: { bold: boolean; fontSize: number; link?: { uri: string } } };
    }[];
    const text = cells.map((c) => c.userEnteredValue.stringValue).join(" ");
    expect(text).toContain("Do not edit this file directly");
    expect(text).toContain("Make all changes in the Even Up app");
    expect(cells.every((c) => c.userEnteredFormat.textFormat.bold && c.userEnteredFormat.textFormat.fontSize >= 20)).toBe(true);
    expect(cells.at(-1)!.userEnteredFormat.textFormat.link).toEqual({ uri: "https://even-up.example" });
    expect(text).not.toContain("Schema");
  });

  it("warns before a hand edit to any data tab, without locking anyone out", () => {
    const [, ...dataTabs] = sheets;
    for (const tab of dataTabs as { properties: { sheetId: number }; protectedRanges: object[] }[]) {
      expect(tab.protectedRanges).toEqual([
        expect.objectContaining({ range: { sheetId: tab.properties.sheetId }, warningOnly: true }),
      ]);
      expect(tab.protectedRanges[0]).not.toHaveProperty("editors");
    }
  });

  it("links to the notice tab by its ID", () => {
    expect(sheets[0].properties.sheetId).toBe(TABS.notice.sheetId);
  });
});
