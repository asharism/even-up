import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGoogle } from "../../../test/fake-google";

const ANA = "ana@example.com";
const BO = "bo@example.com";

let google: FakeGoogle;
let prompts: string[];
/** Who chooses their account in Google's window. */
let user: string;
let stored: Map<string, string>;
let channels: { onmessage?: (event: { data: string }) => void }[];

/** A newly loaded page: the same localStorage as the others. `kept` is its sessionStorage, for a reload. */
async function openTab(kept = new Map<string, string>()) {
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  });
  vi.resetModules();
  const auth = await import("./auth");
  const api = await import("./api");
  return { ...auth, ...api, signIn: () => auth.signIn(api.isSamePerson) };
}

beforeEach(() => {
  google = new FakeGoogle();
  prompts = [];
  channels = [];
  user = ANA;
  vi.stubGlobal("fetch", google.fetch);
  stored = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  });
  vi.stubGlobal(
    "BroadcastChannel",
    class {
      onmessage?: (event: { data: string }) => void;
      constructor() {
        channels.push(this);
      }
      postMessage(data: string) {
        for (const other of channels) if (other !== this) other.onmessage?.({ data });
      }
    },
  );
  vi.stubGlobal("window", {
    google: {
      accounts: {
        oauth2: {
          hasGrantedAllScopes: () => true,
          initTokenClient: ({ callback }: { callback: (r: object) => void }) => ({
            requestAccessToken: ({ prompt }: { prompt: string }) => {
              prompts.push(prompt);
              const token = `token-${google.tokens.size + 1}`;
              google.tokens.set(token, user);
              callback({ access_token: token, expires_in: 3599 });
            },
          }),
        },
      },
    },
  });
});

describe("signing in again after the session expired", () => {
  async function expiredTab({ known = true } = {}) {
    const tab = await openTab();
    await tab.signIn();
    if (known) await tab.getAccountId();
    for (const token of google.tokens.keys()) google.tokens.set(token, "");
    await tab.listSpreadsheets().catch(() => {});
    expect(tab.auth.getStatus()).toBe("expired");
    return { tab, session: tab.auth.getSession() };
  }

  it("keeps the page, and what was typed in it, for the same person", async () => {
    const { tab, session } = await expiredTab();
    expect(await tab.signIn()).toBe(true);
    expect(tab.auth.getStatus()).toBe("signed-in");
    expect(tab.auth.getSession()).toBe(session);
  });

  it("starts over for someone else, who must not see or save what the first person had open", async () => {
    const { tab, session } = await expiredTab();
    user = BO;
    expect(await tab.signIn()).toBe(false);
    expect(tab.auth.getSession()).not.toBe(session);
  });

  it("keeps the page a second time too, even if Google answers nothing else in between", async () => {
    const { tab, session } = await expiredTab();
    await tab.signIn();
    google.fault = ({ url }) => (url.includes("/about") ? "offline" : undefined);
    await tab.getAccountId().catch(() => {});
    google.fault = () => undefined;
    for (const token of google.tokens.keys()) google.tokens.set(token, "");
    await tab.listSpreadsheets().catch(() => {});
    expect(await tab.signIn()).toBe(true);
    expect(tab.auth.getSession()).toBe(session);
  });

  it("knows whose page it is after starting over for someone else", async () => {
    const { tab } = await expiredTab();
    user = BO;
    await tab.signIn();
    await tab.getAccountId();
    const session = tab.auth.getSession();
    for (const token of google.tokens.keys()) google.tokens.set(token, "");
    await tab.listSpreadsheets().catch(() => {});
    expect(await tab.signIn()).toBe(true);
    expect(tab.auth.getSession()).toBe(session);
  });

  it("starts over when it isn't known whose page it was", async () => {
    const { tab, session } = await expiredTab({ known: false });
    expect(await tab.signIn()).toBe(false);
    expect(tab.auth.getSession()).not.toBe(session);
  });

  it("doesn't mistake an earlier person for the one whose page it is", async () => {
    const tab = await openTab();
    await tab.signIn();
    await tab.getAccountId();
    tab.signOut();
    user = BO;
    await tab.signIn(); // and nothing looks up who this is
    for (const token of google.tokens.keys()) google.tokens.set(token, "");
    await tab.listSpreadsheets().catch(() => {});
    user = ANA;
    expect(await tab.signIn()).toBe(false);
  });

  it("stays expired when Google can't say who signed in", async () => {
    const { tab, session } = await expiredTab();
    google.fault = () => "offline";
    await expect(tab.signIn()).rejects.toMatchObject({ kind: "unreachable" });
    expect(tab.auth.getStatus()).toBe("expired");
    expect(tab.auth.getSession()).toBe(session);
  });

  it("doesn't undo signing out while that is being looked up", async () => {
    const { tab } = await expiredTab();
    const signingIn = tab.signIn();
    tab.signOut();
    await expect(signingIn).rejects.toThrow();
    expect(tab.auth.getStatus()).toBe("signed-out");
  });
});

describe("signing out on a shared computer", () => {
  it("makes Google ask which account to use, even after a reload, until someone signs in", async () => {
    const tab = await openTab();
    await tab.signIn();
    tab.signOut();
    const reloaded = await openTab();
    await reloaded.signIn();
    await (await openTab()).signIn();
    expect(prompts).toEqual(["", "select_account", ""]);
  });

  it("signs out the other tabs, which have tokens of their own", async () => {
    const [one, two] = [await openTab(), await openTab()];
    await one.signIn();
    await two.signIn();
    const session = two.auth.getSession();
    one.signOut();
    expect(two.auth.getStatus()).toBe("signed-out");
    expect(two.auth.getSession()).not.toBe(session);
    expect(() => two.getToken()).toThrow();
  });

  it("leaves the other tabs alone when only changing account, because a form may be half filled there", async () => {
    const [one, two] = [await openTab(), await openTab()];
    await one.signIn();
    await two.signIn();
    one.changeAccount();
    expect(one.auth.getStatus()).toBe("signed-out");
    expect(two.auth.getStatus()).toBe("signed-in");
    await one.signIn();
    expect(prompts.at(-1)).toBe("select_account");
  });

  it("still works where the browser refuses a channel between tabs", async () => {
    vi.stubGlobal("BroadcastChannel", class {
      constructor() {
        throw new Error("SecurityError");
      }
    });
    const tab = await openTab();
    await tab.signIn();
    tab.signOut();
    expect(tab.auth.getStatus()).toBe("signed-out");
  });
});

describe("reloading the page", () => {
  const HOUR = 3_600_000;
  const KEY = "even-up:sign-in";
  let kept: Map<string, string>;

  beforeEach(() => {
    kept = new Map();
    vi.useFakeTimers({ now: new Date("2026-06-15T12:00:00Z") });
  });
  afterEach(() => void vi.useRealTimers());

  async function signedIn() {
    const tab = await openTab(kept);
    await tab.signIn();
    vi.advanceTimersByTime(1000);
    return tab;
  }

  it("keeps someone signed in, without opening Google's window", async () => {
    const before = (await signedIn()).getToken();
    const reloaded = await openTab(kept);
    expect(reloaded.auth.getStatus()).toBe("signed-in");
    expect(reloaded.getToken()).toBe(before);
    expect(await reloaded.listSpreadsheets()).toEqual([]);
    expect(prompts).toHaveLength(1);
  });

  // localStorage outlives the tab and is shared by all of them.
  it("never puts the token in localStorage", async () => {
    const token = (await signedIn()).getToken();
    (await openTab(kept)).signOut();
    expect(JSON.stringify([...stored])).not.toContain(token);
  });

  it("drops a token a minute before Google does, so that no save starts with a dying one", async () => {
    await signedIn();
    vi.setSystemTime(Date.now() + HOUR - 61_000);
    expect((await openTab(kept)).auth.getStatus()).toBe("signed-out");
    expect(kept.size).toBe(0);
  });

  it("notices an expiry that passed while the computer slept, and removes the token", async () => {
    const tab = await signedIn();
    vi.setSystemTime(Date.now() + 8 * HOUR); // no timer ran meanwhile
    expect(() => tab.getToken()).toThrow("expired");
    expect(tab.auth.getStatus()).toBe("expired");
    expect(kept.size).toBe(0);
  });

  it("removes a token that Google refuses, or every reload would try it again", async () => {
    const tab = await signedIn();
    for (const token of google.tokens.keys()) google.tokens.set(token, "");
    await tab.listSpreadsheets().catch(() => {});
    expect(tab.auth.getStatus()).toBe("expired");
    expect(kept.size).toBe(0);
  });

  it.each([
    ["not JSON", () => "{"],
    ["null", () => "null"],
    ["no token", (good: object) => JSON.stringify({ ...good, value: "" })],
    ["a token that isn't text", (good: object) => JSON.stringify({ ...good, value: 1 })],
    ["no expiry", (good: object) => JSON.stringify({ ...good, expiresAt: undefined })],
    ["an expiry that isn't a number", (good: object) => JSON.stringify({ ...good, expiresAt: "9999999999999" })],
    ["no time of signing in", (good: object) => JSON.stringify({ ...good, signedInAt: undefined })],
    ["another permission than the app needs now", (good: object) => JSON.stringify({ ...good, scope: "drive" })],
  ])("drops what it can't trust: %s", async (_, spoil) => {
    await signedIn();
    kept.set(KEY, spoil(JSON.parse(kept.get(KEY)!)));
    expect((await openTab(kept)).auth.getStatus()).toBe("signed-out");
    expect(kept.size).toBe(0);
  });

  it.each(["signOut", "changeAccount"] as const)("stays signed out after %s", async (how) => {
    (await signedIn())[how]();
    expect(kept.size).toBe(0);
    expect((await openTab(kept)).auth.getStatus()).toBe("signed-out");
  });

  // Reopening a closed tab, or one the browser unloaded, can bring back storage from before the sign-out.
  it("doesn't sign a tab back in that missed a sign-out elsewhere, even after someone else signed in", async () => {
    await signedIn();
    const closed = new Map(kept);
    const other = await openTab();
    await other.signIn();
    other.signOut();
    vi.advanceTimersByTime(1000);
    user = BO;
    await other.signIn();
    expect((await openTab(closed)).auth.getStatus()).toBe("signed-out");
    expect(closed.size).toBe(0);
  });

  it("works as before, until a reload, where the browser blocks storage", async () => {
    const blocked = () => {
      throw new Error("SecurityError");
    };
    const tab = await openTab();
    vi.stubGlobal("sessionStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
    await tab.signIn();
    expect(tab.auth.getStatus()).toBe("signed-in");
    expect(tab.getToken()).toBeTruthy();
    tab.signOut();
    expect(tab.auth.getStatus()).toBe("signed-out");
    vi.resetModules();
    expect((await import("./auth")).auth.getStatus()).toBe("signed-out");
  });
});
