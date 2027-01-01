import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGoogle, type Fault, type FakeRequest } from "../../test/fake-google";
import { auth, signIn, signOut } from "./google/auth";
import { getAccountId, isSamePerson } from "./google/api";
import { changeRole, listAccess, otherWaysIn, removeAccess, shareGroup } from "./sharing";
import { createGroup, loadGroup } from "./store";

let google: FakeGoogle;
let id: string;
const LINK = "https://even-up.example/group?id=1";
const BO = "bo@example.com";

async function signInAs(user: string) {
  const token = `token-${user}-${google.tokens.size + 1}`;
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
  id = await createGroup("Cabin", "https://even-up.example");
  google.requests = [];
});

const share = (email = BO, role: "writer" | "reader" = "writer") =>
  shareGroup({ id, name: "Cabin" }, email, LINK, role);
const isCreate = (r: FakeRequest) => r.method === "POST";
const isPatch = (r: FakeRequest) => r.method === "PATCH";
const creates = () => google.requests.filter(isCreate).length;
const editors = () => [...google.files.get(id)!.editors];
const viewers = () => [...google.files.get(id)!.viewers];
/** Fails the share itself; with `shared`, Google adds the person anyway. */
function failShare(fault: Fault, shared = false, asReader = false) {
  google.fault = (r) => {
    if (!isCreate(r)) return undefined;
    if (shared) {
      if (asReader) google.files.get(id)!.viewers.add(BO);
      else google.files.get(id)!.editors.add(BO);
    }
    return fault;
  };
}
const refusal = (status: number, reason: string) => ({ status, body: { error: { errors: [{ reason }] } } });

describe("inviting someone", () => {
  it("adds an editor, and Google emails them the Even Up link", async () => {
    expect(await share(` ${BO} `)).toBe("emailed");
    expect(editors()).toEqual([BO]);
    expect(google.emails).toEqual([{ to: BO, message: expect.stringContaining(LINK) }]);
  });

  it.each(["", "bo", "bo@example", "bo@example.com, cy@example.com", "Bo <bo@example.com>"])(
    "sends nothing to Google for %j",
    async (email) => {
      await expect(share(email)).rejects.toMatchObject({ errors: { email: expect.any(String) } });
      expect(google.requests).toEqual([]);
    },
  );

  it("never emails someone who already has access, however the address is typed", async () => {
    google.files.get(id)!.editors.add("bo.smith@gmail.com");
    expect(await share("BoSmith+trips@googlemail.com")).toBe("already");
    expect(await share("ana@example.com")).toBe("already"); // the owner
    expect(creates()).toBe(0);
  });

  it("lets someone who could only look make changes, without another email", async () => {
    google.files.get(id)!.viewers.add(BO);
    expect(await share()).toBe("upgraded");
    expect(editors()).toEqual([BO]);
    expect(google.emails).toEqual([]);
  });

  it("adds a viewer, and Google's email explains they can only look", async () => {
    expect(await share(BO, "reader")).toBe("emailed");
    expect(viewers()).toEqual([BO]);
    expect(google.emails[0]?.message).toMatch(/look at its expenses, payments and balances, but not change them/);
  });

  it("changes nothing when someone who can edit is invited as a viewer", async () => {
    google.files.get(id)!.editors.add(BO);
    expect(await share(BO, "reader")).toBe("already");
    expect(creates()).toBe(0);
    expect(editors()).toEqual([BO]);
  });

  it("sends nothing when someone who can only look is invited as a viewer again", async () => {
    google.files.get(id)!.viewers.add(BO);
    expect(await share(BO, "reader")).toBe("already");
    expect(creates()).toBe(0);
  });
});

describe("when sharing goes wrong", () => {
  it("notices that it worked although the answer was lost, and doesn't send it again", async () => {
    google.fault = (r) => (isCreate(r) ? "answer lost" : undefined);
    expect(await share()).toBe("unsure");
    expect(creates()).toBe(1);
  });

  it("notices that only Google's email failed", async () => {
    failShare(refusal(400, "invalidSharingRequest"), true);
    expect(await share()).toBe("unsure");
  });

  it("counts a viewer added although Google reported an error as unsure", async () => {
    failShare(refusal(400, "invalidSharingRequest"), true, true);
    expect(await share(BO, "reader")).toBe("unsure");
    expect(viewers()).toEqual([BO]);
  });

  it.each([
    [refusal(400, "invalidSharingRequest"), /use it to sign in to Google.*organization may block/],
    [refusal(403, "insufficientFilePermissions"), /organization may block/],
    [refusal(403, "sharingRateLimitExceeded"), /limiting how many people.*Nothing was shared/],
    ["offline" as const, /Couldn't reach Google/],
  ])("explains %j", async (fault, message) => {
    failShare(fault);
    await expect(share()).rejects.toThrow(message);
    expect(editors()).toEqual([]);
  });

  it("admits when it can't tell, and trying again doesn't invite anyone twice", async () => {
    let down = false;
    google.fault = (r) => {
      if (down) return "offline";
      if (!isCreate(r)) return undefined;
      down = true;
      return "answer lost";
    };
    await expect(share()).rejects.toThrow("Couldn't confirm");
    google.fault = () => undefined;
    expect(await share()).toBe("already");
    expect(google.emails).toHaveLength(1);
  });

  it("asks to sign in again, and shares nothing by itself afterwards", async () => {
    google.tokens.clear();
    await expect(share()).rejects.toMatchObject({ kind: "signed-out" });
    expect(auth.getStatus()).toBe("expired");
    await signInAs("ana@example.com");
    expect(creates()).toBe(0);
  });
});

describe("changing access", () => {
  it("turns a viewer into an editor, and an editor into a viewer", async () => {
    google.files.get(id)!.viewers.add(BO);
    const boView = (await listAccess(id)).find((a) => a.email === BO)!;
    expect(boView).toMatchObject({ access: "view" });
    await changeRole(id, boView.id, "writer");
    expect(editors()).toEqual([BO]);
    const boEdit = (await listAccess(id)).find((a) => a.email === BO)!;
    await changeRole(id, boEdit.id, "reader");
    expect(viewers()).toEqual([BO]);
  });

  it("checks whether a role change worked when the answer was lost", async () => {
    await share();
    const [, bo] = await listAccess(id);
    google.fault = (r) => (isPatch(r) ? "answer lost" : undefined);
    await changeRole(id, bo.id, "reader");
    expect(viewers()).toEqual([BO]);
  });

  it("says so when it can't tell whether it worked, or they are gone", async () => {
    await share();
    const [, bo] = await listAccess(id);
    google.fault = () => "offline";
    await expect(changeRole(id, bo.id, "reader")).rejects.toThrow("Couldn't confirm");
    google.fault = () => undefined;
    google.files.get(id)!.editors.clear();
    await expect(changeRole(id, bo.id, "reader")).rejects.toThrow("no longer have access");
  });

  it("says so when Google refuses to change access", async () => {
    await share();
    const [, bo] = await listAccess(id);
    google.fault = (r) => (isPatch(r) ? refusal(403, "insufficientFilePermissions") : undefined);
    await expect(changeRole(id, bo.id, "reader")).rejects.toThrow("use Share there");
  });
});

describe("sharing to view", () => {
  // Viewers live in Drive's access list only. A row for them would put them in every split.
  it("never touches the Sheet, so a viewer doesn't become one of the people", async () => {
    await share(BO, "reader");
    expect(google.requests.filter((r) => r.url.startsWith("https://sheets."))).toEqual([]);
    expect((await loadGroup(id)).members).toEqual([]);
  });
});

describe("the group's name in the invitation", () => {
  const messageFor = async (name: string) => {
    await shareGroup({ id, name }, BO, LINK, "writer");
    return google.emails[0].message;
  };

  it("keeps an ordinary name, with its emoji", async () => {
    expect(await messageFor("Ana's trip 👨‍👩‍👧 2.5 days")).toMatch(/^Join "Ana's trip 👨‍👩‍👧 2.5 days" on Even Up/);
  });

  // Any editor can rename the group, and the email goes out in the name of whoever invites next.
  it.each(["Win at evil.example/prize", "https://evil", "Pay bo@evil", "evil。example", "evil\u200b.example", "evil\u200d.example", "evil\u2024com", "कुछ.भारत", "\n\u202e", "\u200b"])(
    "leaves out a name that could be a link, or has nothing to read: %j",
    async (name) => {
      const message = await messageFor(name);
      expect(message).toMatch(/^Join a group on Even Up/);
      expect(message).not.toContain("evil");
    },
  );

  it("can't be made to look like a message of its own", async () => {
    const message = await messageFor(`Trip"\n\nYour account is locked.\u2028${"Call us now. ".repeat(20)}`);
    const [first, second] = message.split("\n");
    expect(first).toMatch(/^Join "Trip' Your account is locked\. Call us now\. [^"]*…" on Even Up/);
    expect(first.length).toBeLessThan(180);
    expect(second).toBe(LINK);
  });
});

describe("access that isn't one person's", () => {
  it("is named for what it is, so nobody takes a Google Group for a person", async () => {
    await share();
    expect(otherWaysIn(await listAccess(id))).toBeNull();
    google.files.get(id)!.wideAccess = [
      { id: "g", type: "group", role: "writer", emailAddress: "friends@example.com", displayName: "Friends" },
      { id: "d", type: "domain", role: "reader", domain: "example.com" },
      { id: "anyoneWithLink", type: "anyone", role: "reader" },
    ];
    const access = await listAccess(id);
    expect(access.slice(2)).toMatchObject([
      { label: "Everyone in the Google Group Friends", removable: true },
      { label: "Everyone at example.com", removable: false },
      { label: "Anyone with the Sheet's link", removable: false },
    ]);
    expect(otherWaysIn(access)).toBe(
      "everyone in the Google Group Friends and everyone at example.com and anyone with the Sheet's link",
    );
  });
});

it("doesn't send an invitation as someone else who signed in meanwhile", async () => {
  google.files.get(id)!.editors.add("cy@example.com");
  google.files.get(id)!.opened.add("cy@example.com");
  const inviting = share();
  signOut();
  await signInAs("cy@example.com");
  await expect(inviting).rejects.toMatchObject({ kind: "signed-out" });
  expect(google.emails).toEqual([]);
});

describe("who has access", () => {
  it("never offers to remove the owner", async () => {
    await share();
    expect(await listAccess(id)).toMatchObject([
      { role: "Owner", removable: false, access: null },
      { role: "Can edit", email: BO, removable: true, access: "edit" },
    ]);
  });

  it("removes access, which Google answers with an empty reply", async () => {
    await share();
    const [, bo] = await listAccess(id);
    await removeAccess(id, bo.id);
    expect(editors()).toEqual([]);
    await removeAccess(id, bo.id); // someone else got there first
  });

  it("checks whether a removal worked when the answer was lost", async () => {
    await share();
    const [, bo] = await listAccess(id);
    google.fault = (r) => (r.method === "DELETE" ? "answer lost" : undefined);
    await removeAccess(id, bo.id);
    expect(editors()).toEqual([]);
  });

  it("says so when Google refuses, instead of looking as if it worked", async () => {
    await share();
    const [, bo] = await listAccess(id);
    google.fault = (r) => (r.method === "DELETE" ? refusal(403, "insufficientFilePermissions") : undefined);
    await expect(removeAccess(id, bo.id)).rejects.toThrow("use Share there");
  });

  it("lets editors share only while the owner allows it", async () => {
    const file = google.files.get(id)!;
    file.editors.add(BO);
    file.opened.add(BO);
    await signInAs(BO);
    expect(await loadGroup(id)).toMatchObject({ canShare: true });
    file.writersCanShare = false;
    expect(await loadGroup(id)).toMatchObject({ canEdit: true, canShare: false });
  });
});

it("looks the account up again after signing in, because it may be someone else", async () => {
  const ana = await getAccountId();
  await getAccountId();
  expect(google.requests).toHaveLength(1);
  await signInAs(BO);
  expect(await getAccountId()).not.toBe(ana);
  // Callers handle a rejection; an error thrown on the spot would take the page down.
  vi.useFakeTimers({ now: Date.now() + 3600_000 });
  const expired = getAccountId();
  vi.useRealTimers();
  await expect(expired).rejects.toMatchObject({ kind: "signed-out" });
});
