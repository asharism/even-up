import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { netBalances } from "./balances";
import { type Db, openDb } from "./db";
import * as store from "./store";
import type { ExpenseForm } from "./validation";

let dir: string;
let file: string;
let db: Db;
let group: number;
let ana: number, bo: number, cy: number;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "even-up-test-"));
  file = path.join(dir, "not-created-yet", "test.db");
  db = openDb(file);
  group = store.createGroup(db, "Cabin");
  [ana, bo, cy] = ["Ana", "Bo", "Cy"].map((name) => store.addMember(db, group, name));
});

afterEach(() => {
  db.$client.close();
  fs.rmSync(dir, { recursive: true });
});

function dinner(rest: Partial<ExpenseForm> = {}): ExpenseForm {
  return {
    description: "Dinner",
    amount: "100.00",
    date: "2026-12-28",
    payerId: ana,
    splitType: "equal",
    entries: [ana, bo, cy].map((memberId) => ({ memberId, value: "" })),
    ...rest,
  };
}

const payment = () => ({ fromId: bo, toId: ana, amount: "33.33", date: "2026-12-28" });
const load = (id = group) => store.getGroup(db, id)!;
const nets = () => {
  const g = load();
  return netBalances(g.members.map((m) => m.id), g.expenses, g.payments).map((n) => n.cents);
};

describe("persistence", () => {
  it("creates the file on first run and still has everything after a restart", () => {
    store.saveExpense(db, group, dinner());
    store.savePayment(db, group, payment());
    const before = load();

    db.$client.close();
    db = openDb(file); // migrations run again and must leave the data alone

    expect(load()).toEqual(before);
    expect(nets()).toEqual([3333, 0, -3333]);
  });
});

describe("expenses", () => {
  it("replaces the old splits on edit, so balances reflect only the new ones", () => {
    const id = store.saveExpense(db, group, dinner());
    const entries = [{ memberId: bo, value: "75" }, { memberId: cy, value: "25" }];
    store.saveExpense(db, group, dinner({ splitType: "exact", entries }), id);
    expect(load().expenses).toHaveLength(1);
    expect(nets()).toEqual([10000, -7500, -2500]);
  });

  it("changes nothing if writing the splits fails halfway", () => {
    const id = store.saveExpense(db, group, dinner());
    const before = load();
    db.$client.exec(
      `CREATE TRIGGER fail BEFORE INSERT ON expense_splits WHEN NEW.member_id = ${cy}
       BEGIN SELECT RAISE(ABORT, 'disk trouble'); END`,
    );
    expect(() => store.saveExpense(db, group, dinner({ amount: "60" }), id)).toThrow();
    expect(() => store.saveExpense(db, group, dinner({ description: "Lunch" }))).toThrow();
    expect(load()).toEqual(before);
  });

  it("validates on the server even though the form already did", () => {
    const entries = [{ memberId: bo, value: "10" }];
    expect(() => store.saveExpense(db, group, dinner({ splitType: "exact", entries }))).toThrow(store.InputError);
    expect(load().expenses).toEqual([]);
  });

  it("leaves past expenses alone when someone joins later", () => {
    store.saveExpense(db, group, dinner());
    store.addMember(db, group, "Dee");
    expect(nets()).toEqual([6666, -3333, -3333, 0]);
  });

  it("deleting an expense takes its splits and debts with it", () => {
    const id = store.saveExpense(db, group, dinner());
    store.deleteExpense(db, group, id);
    expect(nets()).toEqual([0, 0, 0]);
    expect(db.$client.prepare("SELECT count(*) n FROM expense_splits").get()).toEqual({ n: 0 });
  });
});

describe("settlements", () => {
  it("recording, editing and deleting a payment each move the balances", () => {
    store.saveExpense(db, group, dinner());
    const id = store.savePayment(db, group, payment());
    expect(nets()).toEqual([3333, 0, -3333]);
    store.savePayment(db, group, { ...payment(), amount: "10" }, id);
    expect(nets()).toEqual([5666, -2333, -3333]);
    store.deletePayment(db, group, id);
    expect(nets()).toEqual([6666, -3333, -3333]);
  });
});

describe("groups stay separate", () => {
  it("refuses people from another group and ignores edits addressed through the wrong one", () => {
    const other = store.createGroup(db, "Office");
    const zed = store.addMember(db, other, "Zed");
    expect(() => store.saveExpense(db, group, dinner({ payerId: zed }))).toThrow(store.InputError);
    expect(() => store.savePayment(db, group, { ...payment(), toId: zed })).toThrow(store.InputError);

    const id = store.saveExpense(db, group, dinner());
    const theirs = dinner({ payerId: zed, entries: [{ memberId: zed, value: "" }] });
    expect(() => store.saveExpense(db, other, theirs, id)).toThrow("no longer exists");
    store.deleteExpense(db, other, id);
    expect(nets()).toEqual([6666, -3333, -3333]);
  });

  it("deletes a group with all its history and nothing else", () => {
    const other = store.createGroup(db, "Office");
    store.addMember(db, other, "Zed");
    store.saveExpense(db, group, dinner());
    store.savePayment(db, group, payment());
    store.deleteGroup(db, group);
    expect(store.getGroup(db, group)).toBeNull();
    expect(load(other).members).toHaveLength(1);
    expect(db.$client.prepare("SELECT count(*) n FROM payments").get()).toEqual({ n: 0 });
  });
});

describe("members", () => {
  it("can be removed only while no expense or payment depends on them", () => {
    const dee = store.addMember(db, group, "Dee");
    const eve = store.addMember(db, group, "Eve");
    store.saveExpense(db, group, dinner({ payerId: ana, entries: [{ memberId: bo, value: "" }] }));
    store.savePayment(db, group, { ...payment(), fromId: cy, toId: dee });
    for (const id of [ana, bo, cy, dee]) {
      expect(() => store.removeMember(db, group, id)).toThrow("can't be removed");
    }
    store.removeMember(db, group, eve);
    expect(load().members.map((m) => m.name)).toEqual(["Ana", "Bo", "Cy", "Dee"]);
  });

  it("refuses two people with the same name, who could not be told apart in a list", () => {
    expect(() => store.addMember(db, group, " ana ")).toThrow("already in this group");
    expect(() => store.renameMember(db, group, bo, "Ana")).toThrow("already in this group");
    store.renameMember(db, group, ana, "ANA"); // fixing your own capitalisation is fine
    expect(load().members[0].name).toBe("ANA");
  });
});
