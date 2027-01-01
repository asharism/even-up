import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGoogle, type FakeRequest } from "../../test/fake-google";
import { directDebts, netBalances, simplifiedPayments } from "./balances";
import { InputError } from "./errors";
import { isSamePerson } from "./google/api";
import { auth, signIn, signOut } from "./google/auth";
import { listAccess } from "./sharing";
import * as store from "./store";
import type { ExpenseForm } from "./validation";
import { defaultPayment, describeStanding } from "./you";

let google: FakeGoogle;
let group: string;
let ana: string, bo: string, cy: string;

/** Signs in through the real auth code, with Google's library replaced. */
async function signInAs(user: string) {
  const token = `token-${google.tokens.size + 1}`;
  google.tokens.set(token, user);
  vi.stubGlobal("window", {
    google: {
      accounts: {
        oauth2: {
          hasGrantedAllScopes: () => true,
          initTokenClient: ({ callback }: { callback: (r: object) => void }) => ({
            requestAccessToken: () => callback({ access_token: token, expires_in: 3599 }),
          }),
        },
      },
    },
  });
  await signIn(isSamePerson);
}

beforeEach(async () => {
  google = new FakeGoogle();
  vi.stubGlobal("fetch", google.fetch);
  await signInAs("ana@example.com");
  group = await store.createGroup("Cabin", "https://even-up.example");
  const add = async (name: string) => {
    const row = store.newRow();
    await store.saveMember(group, name, row);
    return row.id;
  };
  [ana, bo, cy] = [await add("Ana"), await add("Bo"), await add("Cy")];
  google.requests = [];
});

const dinner = (rest: Partial<ExpenseForm> = {}): ExpenseForm => ({
  description: "Dinner",
  amount: "100.00",
  date: "2026-12-28",
  payerId: ana,
  splitType: "equal",
  entries: [ana, bo, cy].map((memberId) => ({ memberId, value: "" })),
  ...rest,
});
const payment = (amount = "33.33") => ({ fromId: bo, toId: ana, amount, date: "2026-12-28" });

const load = () => store.loadGroup(group);
async function nets() {
  const g = await load();
  return netBalances(g.members.map((m) => m.id), g.expenses, g.payments).map((n) => n.cents);
}
const isAppend = (r: FakeRequest) => r.url.includes(":append");
const isWrite = (r: FakeRequest) => r.method !== "GET";
const once = (matches: (r: FakeRequest) => boolean, fault: ReturnType<FakeGoogle["fault"]>) => {
  let used = false;
  return (r: FakeRequest) => {
    if (used || !matches(r)) return undefined;
    used = true;
    return fault;
  };
};

describe("expenses", () => {
  it("saves an expense and its splits in one write, so half an expense can't exist", async () => {
    await store.saveExpense(group, dinner(), store.newRow());
    expect(google.requests.filter(isWrite)).toHaveLength(1);
    expect(await nets()).toEqual([6666, -3333, -3333]);
  });

  it("an edit replaces the old split and moves the version on", async () => {
    await store.saveExpense(group, dinner(), store.newRow());
    const [opened] = (await load()).expenses;
    const entries = [{ memberId: bo, value: "75" }, { memberId: cy, value: "25" }];
    await store.saveExpense(group, dinner({ splitType: "exact", entries }), opened);
    expect((await load()).expenses).toMatchObject([{ id: opened.id, version: 2 }]);
    expect(await nets()).toEqual([10000, -7500, -2500]);
  });

  it("a delete keeps the row, so other rows don't move under someone else's save", async () => {
    await store.saveExpense(group, dinner(), store.newRow());
    const [opened] = (await load()).expenses;
    await store.deleteExpense(group, opened);
    expect(await nets()).toEqual([0, 0, 0]);
    expect(google.tab(group, "Expenses")).toHaveLength(2);
  });

  it("checks the form again against the Sheet, not just what was on screen", async () => {
    const stranger = [{ memberId: "zed", value: "" }];
    await expect(store.saveExpense(group, dinner({ entries: stranger }), store.newRow())).rejects.toThrow("in this group");
    expect(google.requests.filter(isWrite)).toEqual([]);
  });

  it("stores text that looks like a formula as text", async () => {
    await store.saveExpense(group, dinner({ description: "=1+1" }), store.newRow());
    // The fake also refuses any write that isn't RAW.
    expect((await load()).expenses[0].description).toBe("=1+1");
  });
});

describe("two people at once", () => {
  it("refuses to save over a change made since the form was opened", async () => {
    await store.saveExpense(group, dinner(), store.newRow());
    const [opened] = (await load()).expenses;
    await store.saveExpense(group, dinner({ amount: "60" }), opened);
    await expect(store.saveExpense(group, dinner({ amount: "90" }), opened)).rejects.toThrow("Someone else changed this");
    await expect(store.deleteExpense(group, opened)).rejects.toThrow("Someone else changed this");
    expect((await load()).expenses[0].amountCents).toBe(6000);
  });

  it("refuses to bring back something that was deleted", async () => {
    await store.savePayment(group, payment(), store.newRow());
    const [opened] = (await load()).payments;
    await store.deletePayment(group, opened);
    await expect(store.savePayment(group, payment("10"), opened)).rejects.toThrow("Someone else deleted this");
    expect((await load()).payments).toEqual([]);
  });

  it("finds the row by ID even if rows moved since the form was opened", async () => {
    await store.saveExpense(group, dinner({ description: "First" }), store.newRow());
    await store.saveExpense(group, dinner({ description: "Second" }), store.newRow());
    const second = (await load()).expenses.find((e) => e.description === "Second")!;
    const rows = google.tab(group, "Expenses");
    rows.push(...rows.splice(1, 1)); // someone sorted the tab
    await store.saveExpense(group, dinner({ description: "Second, edited" }), second);
    expect((await load()).expenses.map((e) => e.description).sort()).toEqual(["First", "Second, edited"]);
  });
});

describe("lost connections", () => {
  it("an append whose answer was lost counts as saved, and is not sent again", async () => {
    google.fault = once(isAppend, "answer lost");
    await store.saveExpense(group, dinner(), store.newRow());
    expect(google.requests.filter(isAppend)).toHaveLength(1);
    expect((await load()).expenses).toHaveLength(1);
  });

  it("an append that never arrived is reported, and trying again adds it once", async () => {
    const row = store.newRow();
    google.fault = once(isAppend, "offline");
    await expect(store.saveExpense(group, dinner(), row)).rejects.toThrow("Couldn't reach Google");
    await store.saveExpense(group, dinner(), row);
    expect((await load()).expenses).toHaveLength(1);
  });

  it("if even checking fails, pressing Save again still can't add it twice", async () => {
    const row = store.newRow();
    let down = false;
    google.fault = (r) => {
      if (down) return "offline";
      if (!isAppend(r)) return undefined;
      down = true;
      return "answer lost";
    };
    await expect(store.saveExpense(group, dinner(), row)).rejects.toThrow("won't be added twice");
    google.fault = () => undefined;
    await store.saveExpense(group, dinner({ amount: "80" }), row); // corrected before trying again
    expect((await load()).expenses).toMatchObject([{ id: row.id, amountCents: 8000 }]);
  });

  it("an edit whose answer was lost is not mistaken for someone else's change", async () => {
    await store.saveExpense(group, dinner(), store.newRow());
    const [opened] = (await load()).expenses;
    google.fault = once((r) => r.method === "PUT", "answer lost");
    await store.saveExpense(group, dinner({ amount: "60" }), opened);
    await store.saveExpense(group, dinner({ amount: "60" }), opened); // pressed again
    expect((await load()).expenses).toMatchObject([{ version: 2, amountCents: 6000 }]);
  });
});

describe("signing in", () => {
  it("a refused token asks to sign in again, saves nothing, and then the same save works", async () => {
    const row = store.newRow();
    google.tokens.clear();
    await expect(store.saveExpense(group, dinner(), row)).rejects.toMatchObject({ kind: "signed-out" });
    expect(auth.getStatus()).toBe("expired");
    await signInAs("ana@example.com");
    await store.saveExpense(group, dinner(), row);
    expect((await load()).expenses).toHaveLength(1);
  });

  it("a token past its lifetime is not sent at all", async () => {
    vi.useFakeTimers({ now: Date.now() + 3600_000 });
    await expect(load()).rejects.toMatchObject({ kind: "signed-out" });
    expect(google.requests).toEqual([]);
    vi.useRealTimers();
  });
});

describe("Google's errors become advice", () => {
  it.each([
    [429, {}, "busy", /Wait a minute/],
    [403, { errors: [{ reason: "userRateLimitExceeded" }] }, "busy", /Wait a minute/],
    [403, { details: [{ reason: "SERVICE_DISABLED" }] }, "setup", /enable it in Google Cloud/],
    [403, { errors: [{ reason: "appNotAuthorizedToFile" }] }, "no-access", /can't open this file/],
    [403, {}, "forbidden", /as an Editor/],
    [404, {}, "no-access", /can't open this file/],
    [503, {}, "unreachable", /Try again/],
  ])("%i %j", async (status, error, kind, message) => {
    google.fault = () => ({ status, body: { error } });
    await expect(store.listGroups()).rejects.toMatchObject({ kind, message: expect.stringMatching(message) });
  });
});

describe("members", () => {
  it("can be removed only while no expense or payment depends on them", async () => {
    await store.saveExpense(group, dinner({ entries: [{ memberId: ana, value: "" }] }), store.newRow());
    await store.savePayment(group, payment(), store.newRow());
    const { members } = await load();
    await expect(store.removeMember(group, members[0])).rejects.toThrow("can't be removed");
    await expect(store.removeMember(group, members[1])).rejects.toThrow("can't be removed");
    await store.removeMember(group, members[2]);
    expect((await load()).members.map((m) => m.name)).toEqual(["Ana", "Bo"]);
  });

  it("stay while a row with a problem still mentions them, so it can be repaired", async () => {
    await store.saveExpense(group, dinner(), store.newRow());
    google.tab(group, "Expenses")[1][5] = 1; // the amount
    const data = await load();
    expect(data.badRows).toHaveLength(1);
    await expect(store.removeMember(group, data.members[2])).rejects.toThrow("can't be removed");
  });

  it("can't share a name, since lists could not tell them apart", async () => {
    await expect(store.saveMember(group, " ana ", store.newRow())).rejects.toThrow("already in this group");
    await store.saveMember(group, "ANA", (await load()).members[0]); // fixing your own is fine
  });

  it("who join later don't change past expenses", async () => {
    await store.saveExpense(group, dinner(), store.newRow());
    await store.saveMember(group, "Dee", store.newRow());
    expect(await nets()).toEqual([6666, -3333, -3333, 0]);
  });
});

describe("sharing", () => {
  it("someone else can open the file only once it is shared and they chose it in Picker", async () => {
    const file = google.files.get(group)!;
    await signInAs("bo@example.com");
    file.editors.add("bo@example.com");
    await expect(load()).rejects.toMatchObject({ kind: "no-access" });
    file.opened.add("bo@example.com"); // what choosing it does
    expect(await load()).toMatchObject({ name: "Cabin", canEdit: true, canDelete: false });
    expect(await store.listGroups()).toEqual([{ id: group, name: "Cabin", shared: true, canEdit: true }]);
    await store.saveExpense(group, dinner(), store.newRow());
    expect(await nets()).toEqual([6666, -3333, -3333]);
  });

  it("a viewer can look but not save", async () => {
    const file = google.files.get(group)!;
    file.viewers.add("cy@example.com");
    file.opened.add("cy@example.com");
    await signInAs("cy@example.com");
    expect(await load()).toMatchObject({ canEdit: false });
    await expect(store.saveExpense(group, dinner(), store.newRow())).rejects.toMatchObject({ kind: "forbidden" });
  });
});

describe("as a viewer", () => {
  const viewer = "vi@example.com";
  const everything = () => JSON.stringify([google.files.get(group)!.name, google.files.get(group)!.tabs]);
  const writes = () => google.requests.filter((r) => r.method !== "GET");

  /** Older Sheets have no "On hold" column until the first hold. */
  async function viewSheet(held: boolean) {
    await store.saveExpense(group, dinner(), store.newRow());
    await store.savePayment(group, payment(), store.newRow());
    await store.saveMember(group, "Dee", store.newRow());
    if (held) await store.setHold(group, true, (await load()).expenses[0]);
    expect(google.tab(group, "About")[0][1]).toBe(held ? 2 : 1);
    google.files.get(group)!.viewers.add(viewer);
    google.files.get(group)!.opened.add(viewer);
    await signInAs(viewer);
    google.requests = [];
  }

  describe.each([
    ["an older Sheet", false],
    ["a Sheet with holds", true],
  ])("of %s", (_, held) => {
    beforeEach(() => viewSheet(held));

    // Google would refuse a write, so opening the group would fail for them.
    it("opens the group without writing anything", async () => {
      const [summary] = await store.listGroups();
      expect(summary).toMatchObject({ id: group, shared: true, canEdit: false });
      await store.loadStanding(summary);
      expect(await load()).toMatchObject({
        canEdit: false,
        canDelete: false,
        canShare: false,
        expenses: [{ onHold: held }],
        payments: [{}],
      });
      expect(writes()).toEqual([]);
    });

    it.each<[string, (g: store.Group) => Promise<unknown>]>([
      ["add a person", () => store.saveMember(group, "Vi", store.newRow())],
      ["remove a person", (g) => store.removeMember(group, g.members[3])],
      ["add an expense", () => store.saveExpense(group, dinner(), store.newRow())],
      ["edit an expense", (g) => store.saveExpense(group, dinner({ amount: "1" }), g.expenses[0])],
      ["delete an expense", (g) => store.deleteExpense(group, g.expenses[0])],
      ["change a hold", (g) => store.setHold(group, !held, g.expenses[0])],
      ["record a payment", () => store.savePayment(group, payment(), store.newRow())],
      ["delete a payment", (g) => store.deletePayment(group, g.payments[0])],
      ["refresh the Balances tab", (g) => store.writeBalancesTab(g)],
      ["rename the group", () => store.renameGroup(group, "Elsewhere")],
      ["delete the group", () => store.deleteGroup(group)],
    ])("can't %s", async (_, write) => {
      const before = everything();
      await expect(write(await load())).rejects.toMatchObject({ kind: "forbidden" });
      expect(everything()).toBe(before);
    });
  });

  it("is never someone an expense can be split with, or paid by", async () => {
    await viewSheet(false);
    await signInAs("ana@example.com");
    const [{ id }] = (await listAccess(group)).filter((a) => a.email === viewer);
    expect((await load()).members.map((m) => m.name)).toEqual(["Ana", "Bo", "Cy", "Dee"]);
    google.requests = [];
    for (const who of [viewer, id]) {
      const split = dinner({ entries: [{ memberId: who, value: "" }] });
      await expect(store.saveExpense(group, split, store.newRow())).rejects.toBeInstanceOf(InputError);
      await expect(store.saveExpense(group, dinner({ payerId: who }), store.newRow())).rejects.toBeInstanceOf(InputError);
      await expect(store.savePayment(group, { ...payment(), fromId: who }, store.newRow())).rejects.toBeInstanceOf(InputError);
    }
    expect(writes()).toEqual([]);
  });
});

describe("standings in the list of groups", () => {
  const standing = async (you: string | null = null) => {
    const { group, nets } = await store.loadStanding((await store.listGroups())[0]);
    return describeStanding(group, nets, you);
  };
  const reads = () => google.requests.filter((r) => r.url.includes("batchGet")).length;

  it("names the payments that would settle the group", async () => {
    expect(await standing()).toBe("No expenses yet");
    await store.saveExpense(group, dinner({ entries: [ana, bo].map((memberId) => ({ memberId, value: "" })) }), store.newRow());
    expect(await standing()).toBe("To settle: Bo pays Ana $50.00");
    expect(await standing(bo)).toBe("You owe $50.00"); // the same read serves whoever is asking
    await store.savePayment(group, payment("50"), store.newRow());
    expect(await standing()).toBe("Everyone is even");
  });

  it("never shows a figure when some rows were left out of it", async () => {
    await store.saveExpense(group, dinner(), store.newRow());
    google.tab(group, "Expenses")[1][5] = 12345;
    google.files.get(group)!.modifiedTime = "after the hand edit";
    expect(await standing()).toBe("Some rows need fixing");
  });

  it("reads a group again only when it changed, to leave Google's quota for saving", async () => {
    await standing();
    const before = reads();
    await standing();
    expect(reads()).toBe(before);
    google.files.get(group)!.modifiedTime = "someone else saved";
    await standing();
    expect(reads()).toBe(before + 1);
  });

  it("tries again after a failure instead of remembering it", async () => {
    google.files.get(group)!.modifiedTime = "new";
    google.fault = (r) => (r.url.includes("batchGet") ? "offline" : undefined);
    await expect(standing()).rejects.toMatchObject({ kind: "unreachable" });
    google.fault = () => undefined;
    expect(await standing()).toBe("No expenses yet");
  });
});

describe("the file", () => {
  it("is still readable when tabs are reordered, because they are found by name", async () => {
    google.files.get(group)!.tabs.reverse();
    expect((await load()).members).toHaveLength(3);
  });

  it("explains a renamed tab instead of showing an empty group", async () => {
    google.files.get(group)!.tabs.find((t) => t.title === "Expenses")!.title = "Costs";
    await expect(load()).rejects.toThrow("one of its tabs was renamed or deleted");
  });

  it("goes to the trash rather than being erased, and says so when opened", async () => {
    await store.deleteGroup(group);
    expect(await store.listGroups()).toEqual([]);
    await expect(load()).rejects.toThrow("in the Google Drive trash");
  });
});

describe("putting an expense on hold", () => {
  // Lunch always counts, so a hold that leaks or that hides too much both change the numbers.
  const lunch = () => dinner({ description: "Lunch", amount: "30", payerId: bo, entries: [ana, bo].map((memberId) => ({ memberId, value: "" })) });
  const find = async (description: string) => (await load()).expenses.find((e) => e.description === description)!;
  const about = () => google.tab(group, "About")[0][1];
  const row = () => google.tab(group, "Expenses")[1];

  /** Every figure the app shows, for one state of the group. */
  async function figures() {
    const g = await load();
    const ids = g.members.map((m) => m.id);
    const n = netBalances(ids, g.expenses, g.payments);
    await store.writeBalancesTab(g);
    const { group: listed, nets: listedNets } = await store.loadStanding({
      id: group,
      name: "Cabin",
      shared: false,
      canEdit: true,
    });
    return {
      nets: n,
      fewer: simplifiedPayments(n),
      direct: directDebts(ids, g.expenses, g.payments),
      form: defaultPayment(n, cy),
      home: [ana, bo, cy, null].map((you) => describeStanding(listed, listedNets, you).replace(/, not counting.*/, "")),
      sheet: google.tab(group, "Balances").slice(2).map((r) => [...r]),
    };
  }

  beforeEach(async () => {
    await store.saveExpense(group, dinner(), store.newRow());
    await store.saveExpense(group, lunch(), store.newRow());
    google.requests = [];
  });

  it("changes every figure to what it would be without the expense, and release brings it all back", async () => {
    await store.savePayment(group, payment("5"), store.newRow()); // payments count whatever is on hold
    const [before, contentBefore] = [await figures(), row().slice(3, 11)];
    await store.setHold(group, true, await find("Dinner"));
    const held = await figures();
    await store.setHold(group, false, await find("Dinner"));
    expect(await figures()).toEqual(before);
    expect(row().slice(3, 11)).toEqual(contentBefore);

    await store.deleteExpense(group, await find("Dinner"));
    expect(held).toEqual(await figures());
    expect(held.nets.map((n) => n.cents)).toEqual([-2000, 2000, 0]);
  });

  it("says in the list of groups and in the Sheet that the numbers aren't complete", async () => {
    await store.deleteExpense(group, await find("Lunch"));
    await store.setHold(group, true, await find("Dinner"));
    const { group: g, nets: n } = await store.loadStanding({ id: group, name: "Cabin", shared: false, canEdit: true });
    expect(describeStanding(g, n, bo)).toBe("Everyone is even, not counting $100.00 on hold");
    await store.writeBalancesTab(await load());
    expect(google.tab(group, "Balances")[1][0]).toBe("Not counting 1 expense on hold, $100.00.");
    await store.setHold(group, false, await find("Dinner"));
    await store.writeBalancesTab(await load());
    expect(google.tab(group, "Balances")[1][0]).toBe("");
  });

  it("leaves an old Sheet as older copies of the app expect until something is held", async () => {
    await store.saveExpense(group, dinner({ amount: "60" }), await find("Dinner"));
    expect(about()).toBe(1);
    expect(google.tab(group, "Expenses").every((r) => r.length === 11)).toBe(true);
  });

  it("shuts out older copies before the first hold exists, and only once", async () => {
    google.before = (r) => {
      // Older copies ignore column L, so a TRUE there must never be seen with schema 1.
      if (isWrite(r) && JSON.stringify(r.body).includes("true]")) expect(about()).toBe(2);
    };
    await store.setHold(group, true, await find("Dinner"));
    expect(google.tab(group, "Expenses")[0][11]).toBe("On hold");
    expect([about(), row()[1], row()[11]]).toEqual([2, 2, true]);
    google.requests = [];
    await store.setHold(group, true, await find("Lunch"));
    expect(google.requests.filter(isWrite)).toHaveLength(1);
    expect((await load()).expenses.every((e) => e.onHold)).toBe(true);
  });

  it.each([0, 1, 2])("can be tried again when the first hold stops after %i of its three writes", async (done) => {
    const [opened, before] = [await find("Dinner"), await nets()];
    let writes = 0;
    google.fault = (r) => (isWrite(r) && writes++ === done ? "offline" : undefined);
    await expect(store.setHold(group, true, opened)).rejects.toThrow("Couldn't reach Google");
    expect(await nets()).toEqual(before); // still readable, and nothing is half held
    await store.setHold(group, true, opened);
    expect(await find("Dinner")).toMatchObject({ onHold: true, version: 2 });
    expect(about()).toBe(2);
  });

  it("won't turn someone's notes in column L into holds", async () => {
    google.tab(group, "Expenses")[2][11] = true;
    const opened = await find("Dinner");
    await expect(store.setHold(group, true, opened)).rejects.toThrow("Column L");
    expect(google.requests.filter(isWrite)).toEqual([]);
  });

  it("stays when the expense is edited, by this app or by a row write from an older copy", async () => {
    await store.setHold(group, true, await find("Dinner"));
    await store.saveExpense(group, dinner({ amount: "60" }), await find("Dinner"));
    expect(await find("Dinner")).toMatchObject({ amountCents: 6000, onHold: true, version: 3 });
    const old = [...row().slice(0, 11)];
    old[1] = 4;
    await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${group}/values/Expenses!A2:K2?valueInputOption=RAW`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${[...google.tokens.keys()].at(-1)}` },
      body: JSON.stringify({ values: [old] }),
    });
    expect(await find("Dinner")).toMatchObject({ onHold: true, version: 4 });
  });

  it("survives an edit whose write lands just after it", async () => {
    const opened = await find("Dinner");
    google.before = (r) => {
      if (r.method !== "PUT") return;
      google.before = () => {};
      google.tab(group, "Expenses")[0][11] = "On hold";
      google.tab(group, "About")[0][1] = 2;
      row()[1] = 2;
      row()[11] = true;
    };
    await store.saveExpense(group, dinner({ amount: "60" }), opened);
    expect(await find("Dinner")).toMatchObject({ amountCents: 6000, onHold: true });
  });

  it("follows the same conflict rules as an edit", async () => {
    const opened = await find("Dinner");
    await store.saveExpense(group, dinner({ amount: "60" }), opened);
    await expect(store.setHold(group, true, opened)).rejects.toThrow("Someone else changed this");

    const again = await find("Dinner");
    await store.setHold(group, true, again);
    await expect(store.saveExpense(group, dinner({ amount: "90" }), again)).rejects.toThrow("Someone else changed this");
    expect(await find("Dinner")).toMatchObject({ amountCents: 6000, onHold: true });

    const held = await find("Dinner");
    await store.deleteExpense(group, held);
    await expect(store.setHold(group, false, held)).rejects.toThrow("Someone else deleted this");
  });

  it("isn't written twice when Google's answer is lost", async () => {
    const opened = await find("Dinner");
    const holds = (r: FakeRequest) => isWrite(r) && decodeURIComponent(r.url).includes("Expenses!A2:L2");
    google.fault = once(holds, "answer lost");
    await store.setHold(group, true, opened);
    await store.setHold(group, true, opened); // pressed again
    expect(google.requests.filter(holds)).toHaveLength(1);
    expect(await find("Dinner")).toMatchObject({ onHold: true, version: 2 });
  });

  it("doesn't hide that an edit was saved when Google's answer to the edit is lost", async () => {
    await store.setHold(group, true, await find("Dinner"));
    const opened = await find("Dinner");
    google.fault = once((r) => r.method === "PUT", "answer lost");
    await store.saveExpense(group, dinner({ amount: "60" }), opened);
    await store.saveExpense(group, dinner({ amount: "60" }), opened); // pressed again
    expect(await find("Dinner")).toMatchObject({ amountCents: 6000, onHold: true, version: 3 });
  });

  it("still needs its people, so releasing it can't name someone who is gone", async () => {
    await store.setHold(group, true, await find("Dinner"));
    const cyRow = (await load()).members.find((m) => m.id === cy)!;
    await expect(store.removeMember(group, cyRow)).rejects.toThrow("can't be removed");
  });
});

describe("the Balances tab", () => {
  it("says when it was worked out and that hand edits aren't included", async () => {
    await store.saveExpense(group, dinner(), store.newRow());
    await store.writeBalancesTab(await load(), new Date("2026-12-28T15:04:00Z"));
    const [note, , header, ...rows] = google.tab(group, "Balances");
    expect(note[0]).toMatch(/2026-12-28 15:04 UTC.*may be out of date/);
    expect(header).toEqual(["Person", "Standing", "Amount"]);
    expect(rows).toEqual([["Ana", "is owed", "$66.66"], ["Bo", "owes", "$33.33"], ["Cy", "owes", "$33.33"]]);
  });

  it("doesn't keep showing someone who was removed", async () => {
    await store.writeBalancesTab(await load());
    await store.removeMember(group, (await load()).members[2]);
    await store.writeBalancesTab(await load());
    expect(google.tab(group, "Balances").flat()).not.toContain("Cy");
  });
});

describe("when someone else signs in while a save is on its way", () => {
  const row = { id: "dinner" };
  it.each([
    ["a name", () => store.saveMember(group, "Dee", store.newRow())],
    ["the group's first hold", () => store.setHold(group, true, { ...row, version: 1 })],
  ])("never writes %s as them, though they could edit the group too", async (_, save) => {
    const file = google.files.get(group)!;
    file.editors.add("bo@example.com");
    file.opened.add("bo@example.com");
    await store.saveExpense(group, dinner(), row);
    google.requests = [];
    const saving = save();
    signOut();
    await signInAs("bo@example.com");
    await expect(saving).rejects.toMatchObject({ kind: "signed-out" });
    expect(google.requests.filter((r) => r.method !== "GET")).toEqual([]);
  });
});

it("doesn't begin a hold for someone who signed out while the group was being read", async () => {
  await store.saveExpense(group, dinner(), { id: "dinner" });
  await store.setHold(group, true, { id: "dinner", version: 1 }); // column L is there from now on
  const saving = store.setHold(group, false, { id: "dinner", version: 2 });
  signOut();
  await signInAs("ana@example.com");
  google.requests = [];
  await expect(saving).rejects.toMatchObject({ kind: "signed-out" });
  expect(google.requests.filter((r) => r.method !== "GET")).toEqual([]);
});

describe("the group in the address", () => {
  it("is used only if it can be one of Google's IDs, or the request would go somewhere else", () => {
    expect(store.isGroupId("1AbC_d-9")).toBe(true);
    for (const id of ["", ".", "..", "a/b", "a,b", "a?b", "a b", "a\n"]) expect(store.isGroupId(id)).toBe(false);
  });
});
