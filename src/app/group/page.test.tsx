// @vitest-environment happy-dom
// What must happen to the page itself when the person changes. The rest of the group is tested without a browser.
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecapPanel } from "@/components/recap";
import { RequireSignIn } from "@/components/sign-in";
import { useGroup } from "@/components/use-group";
import { useRemote } from "@/components/use-remote";
import { getAccountId, isSamePerson, listSpreadsheets } from "@/lib/google/api";
import { auth, signIn, signOut } from "@/lib/google/auth";
import { createGroup } from "@/lib/store";
import { type FakeRequest, FakeGoogle } from "../../../test/fake-google";
import GroupPage from "./page";

const ANA = "ana@example.com";
const BO = "bo@example.com";

let google: FakeGoogle;
let id: string;
/** What the address says, which isn't always a real ID. */
let inAddress: string;
let withRecap = false;
let save: (() => Promise<void>) | undefined;
let root: Root;

vi.mock("@/lib/google/config", () => ({ config: { clientId: "client" }, missingConfig: [] }));
vi.mock("@/lib/google/load-script", () => ({ loadScript: async () => {} }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams({ id: inAddress }), usePathname: () => "/group" }));
vi.mock("@/components/app-frame", () => ({ AppFrame: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/components/group-view", () => ({
  GroupView: function View() {
    const { change } = useGroup();
    const [typed, setTyped] = useState("");
    save = () => change(async () => {});
    return (
      <>
        <button onClick={() => setTyped("half typed")}>{typed || "empty"}</button>
        {withRecap && <RecapPanel open onOpenChange={() => {}} finalFocus={() => undefined} />}
      </>
    );
  },
}));

const signInAs = async (user: string) => {
  vi.stubGlobal("google", {
    accounts: {
      oauth2: {
        hasGrantedAllScopes: () => true,
        initTokenClient: ({ callback }: { callback: (r: object) => void }) => ({
          requestAccessToken: () => {
            const token = `token-${google.tokens.size + 1}`;
            google.tokens.set(token, user);
            callback({ access_token: token, expires_in: 3599 });
          },
        }),
      },
    },
  });
  await signIn(isSamePerson);
  await getAccountId();
};

/** Lets answers arrive and React show them. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));
const show = async (page: React.ReactNode) => {
  act(() => root.render(page));
  await settle();
};
const form = () => document.querySelector("button")?.textContent;

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  google = new FakeGoogle();
  vi.stubGlobal("fetch", google.fetch);
  await signInAs(ANA);
  id = inAddress = await createGroup("Lake cabin", "https://even-up.example");
  const file = google.files.get(id)!;
  file.editors.add(BO);
  file.opened.add(BO);
  document.title = "Even Up";
  root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
  act(() => root.unmount());
  signOut();
});

describe("a group's page when the person changes", () => {
  const expire = async () => {
    for (const token of google.tokens.keys()) google.tokens.set(token, "");
    act(() => void window.dispatchEvent(new Event("focus")));
    await settle();
    expect(auth.getStatus()).toBe("expired");
  };

  it("keeps a half-filled form for the same person, and never hands it to another", async () => {
    await show(<GroupPage />);
    act(() => document.querySelector("button")!.click());
    await expire();
    await act(() => signInAs(ANA));
    await settle();
    expect(form()).toBe("half typed");
    await expire();
    await act(() => signInAs(BO));
    await settle();
    expect(form()).toBe("empty");
  });

  it("starts over what was typed outside a group too, like a new group's name", async () => {
    const Name = () => {
      const [typed, setTyped] = useState("empty");
      return <button onClick={() => setTyped("half typed")}>{typed}</button>;
    };
    await show(<RequireSignIn><Name /></RequireSignIn>);
    act(() => document.querySelector("button")!.click());
    for (const token of google.tokens.keys()) google.tokens.set(token, "");
    await listSpreadsheets().catch(() => {});
    await act(() => signInAs(BO));
    expect(form()).toBe("empty");
  });

  it("takes the group's name out of the browser tab at sign-out", async () => {
    await show(<GroupPage />);
    expect(document.title).toBe("Lake cabin · Even Up");
    act(signOut);
    expect(document.title).toBe("Even Up");
  });

  it("closes the Recap, which is in the address, so it doesn't open for the next person", async () => {
    withRecap = true;
    window.history.replaceState(null, "", `/group?id=${id}&panel=recap`);
    await show(<GroupPage />);
    expect(document.body.textContent).toContain("Not much to look back on yet");
    for (const token of google.tokens.keys()) google.tokens.set(token, ""); // an open dialog holds back a refresh
    await listSpreadsheets().catch(() => {});
    expect(auth.getStatus()).toBe("expired");
    await act(() => signInAs(ANA));
    await settle();
    expect(window.location.search).toContain("panel=recap"); // the same person goes on
    withRecap = false;
    act(signOut);
    await settle();
    expect(document.body.textContent).not.toContain("Not much to look back on yet");
    expect(window.location.search).toBe(`?id=${id}`);
  });

  it("doesn't write the Balances tab as the next person", async () => {
    const isWrite = (r: FakeRequest) => r.method !== "GET";
    await show(<GroupPage />);
    google.requests = [];
    await act(() => save!());
    await settle();
    expect(google.requests.filter(isWrite)).not.toEqual([]); // it does for the person who saved

    google.requests = [];
    let changed: Promise<void> | undefined;
    google.before = () => {
      if (changed) return;
      changed = Promise.resolve(); // once, and not for the sign-in's own requests
      signOut();
      changed = signInAs(BO);
    };
    await act(() => save!());
    await changed;
    await settle();
    expect(google.requests.filter(isWrite)).toEqual([]);
  });

  it("asks Google nothing for an address that can't be a group", async () => {
    inAddress = "..";
    google.requests = [];
    await show(<GroupPage />);
    expect(google.requests).toEqual([]);
  });
});

describe("data that outlives a page, like the list of groups", () => {
  const answers: ((value: string) => void)[] = [];
  const load = () => new Promise<string>((resolve) => void answers.push(resolve));
  const List = () => <p>{useRemote(load).data ?? "nothing"}</p>;
  const text = () => document.querySelector("p")!.textContent;

  it("is gone at sign-out, and an answer that was still on its way doesn't bring it back", async () => {
    await show(<List />);
    answers.shift()!("Ana's groups");
    await settle();
    expect(text()).toBe("Ana's groups");
    act(() => void window.dispatchEvent(new Event("focus")));
    act(signOut);
    expect(text()).toBe("nothing");
    answers.shift()!("Ana's groups, late");
    await settle();
    expect(text()).toBe("nothing");
  });
});
