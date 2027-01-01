import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ExpenseBody } from "@/components/expense-dialog";
import { GroupView } from "@/components/group-view";
import { HomeView } from "@/components/home-view";
import { PeopleBody } from "@/components/members-card";
import { RecapBody } from "@/components/recap";
import { AccessList, removalText, ShareBody } from "@/components/share-card";
import { GroupsContext } from "@/components/use-groups";
import { GroupContext } from "@/components/use-group";
import type { Access } from "@/lib/sharing";
import type { Group } from "@/lib/store";
import { type Place, presentSteps, type TargetId, tourSteps } from "@/lib/tour";

vi.stubGlobal("window", { location: { origin: "https://even-up.example", href: "https://even-up.example/group?id=sheet-1" } });

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {} }),
  useSearchParams: () => new URLSearchParams("id=sheet-1"),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const groupsValue = { data: [], error: null, loading: false, reload: async () => [] };

const memberIds = { ana: "ana-id", bo: "bo-id" };

const groupBase = {
  id: "sheet-1",
  name: "Trip",
  canDelete: true,
  canShare: true,
  badRows: [],
  holdColumn: "missing" as const,
  rows: { members: new Map(), expenses: new Map(), payments: new Map() },
  members: [
    { id: memberIds.ana, version: 1, name: "Ana" },
    { id: memberIds.bo, version: 1, name: "Bo" },
  ],
  expenses: [
    {
      id: "e1",
      version: 1,
      description: "Dinner",
      amountCents: 5000,
      date: "2026-12-28",
      payerId: memberIds.ana,
      splitType: "equal" as const,
      splits: [
        { memberId: memberIds.ana, amountCents: 2500, value: null },
        { memberId: memberIds.bo, amountCents: 2500, value: null },
      ],
      onHold: false,
    },
    {
      id: "e2",
      version: 1,
      description: "Tickets",
      amountCents: 8000,
      date: "2026-12-29",
      payerId: memberIds.bo,
      splitType: "equal" as const,
      splits: [
        { memberId: memberIds.ana, amountCents: 4000, value: null },
        { memberId: memberIds.bo, amountCents: 4000, value: null },
      ],
      onHold: true,
    },
  ],
  payments: [
    {
      id: "p1",
      version: 1,
      fromId: memberIds.bo,
      toId: memberIds.ana,
      amountCents: 1000,
      date: "2026-12-30",
    },
  ],
};

function render(group: Group, ui = <GroupView />) {
  return renderToStaticMarkup(
    <GroupsContext value={groupsValue}>
      <GroupContext
        value={{
          group,
          account: "account-ana",
          change: async () => {},
          refresh: async () => {},
          refreshing: false,
          refreshError: null,
          balancesTabFailed: false,
        }}
      >
        {ui}
      </GroupContext>
    </GroupsContext>,
  );
}

function controls(html: string): string[] {
  const items: string[] = [];
  const strip = (s: string) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)) {
    const attrs = m[1];
    const label =
      (/aria-label="([^"]*)"/.exec(attrs)?.[1] ?? strip(m[2])) || "button";
    items.push(`button:${label}`);
  }
  for (const m of html.matchAll(/<input\b([^>]*)\/?>/gi)) items.push(`input:${/id="([^"]*)"/.exec(m[1])?.[1] ?? "input"}`);
  if (/<select\b/i.test(html)) items.push("select");
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const text = strip(m[2]);
    items.push(`link:${text}`);
  }
  return items.sort();
}

describe("what a viewer sees in a group", () => {
  const editor = { ...groupBase, canEdit: true } satisfies Group;
  const viewer = { ...groupBase, canEdit: false, canDelete: false, canShare: false } satisfies Group;

  it("shows only the controls a viewer may use", () => {
    const html = render(viewer);
    expect(html).toContain("View only");
    expect(html).not.toContain("Which one is you?");
    const wrap = (node: React.ReactNode) =>
      renderToStaticMarkup(
        <GroupContext
          value={{
            group: viewer,
            account: "account-ana",
            change: async () => {},
            refresh: async () => {},
            refreshing: false,
            refreshError: null,
            balancesTabFailed: false,
          }}
        >
          {node}
        </GroupContext>,
      );
    expect(wrap(<ShareBody />)).toContain("Open in Google Sheets");
    expect(wrap(<PeopleBody />)).not.toContain("Add a person");
    // Everything a viewer can press. Anything else here needs a reason why Google wouldn't refuse it.
    expect(controls(html)).toEqual([
      "button:DinnerAna paidDec 28, 2026Mon28$50.00",
      "button:Fewer payments",
      "button:People",
      "button:People",
      "button:People",
      "button:Recap",
      "button:Refresh",
      "button:Settings",
      "button:Settings",
      "button:Sheet",
      "button:Sheet",
      "button:Sheet",
      "button:Show 1 payment",
      "button:Sidebar",
      "button:TicketsOn holdBo paidDec 29, 2026Tue29$80.00",
      "button:Who owes whom",
      "link:",
      "link:",
      "link:Balances",
      "link:Balances",
      "link:Even Up",
      "link:Expenses",
      "link:Expenses",
      "link:Groups",
    ]);
  });

  it("still shows edit and share controls to someone who can make changes", () => {
    const html = render(editor);
    expect(html).toContain("Add expense");
    expect(html).toContain("Record payment");
    expect(
      renderToStaticMarkup(
        <GroupContext
          value={{
            group: editor,
            account: "account-ana",
            change: async () => {},
            refresh: async () => {},
            refreshing: false,
            refreshError: null,
            balancesTabFailed: false,
          }}
        >
          <ShareBody />
        </GroupContext>,
      ),
    ).toContain("Share and email them");
  });
});

describe("a row in the lists", () => {
  // Shares and the split are only on the opened expense, or the row grows a third line again.
  it.each([["an editor", true], ["a viewer", false]])("has two lines and the full date for %s", (_, canEdit) => {
    vi.setSystemTime("2026-12-31T12:00:00");
    const html = render({ ...groupBase, canEdit });
    vi.useRealTimers();
    expect(controls(html).find((c) => c.startsWith("button:Tickets"))).toBe(
      "button:TicketsOn holdBo paidDec 29, 2026Tue29$80.00",
    );
    expect(html.replace(/<[^>]+>/g, "")).toContain("Bo paid AnaDec 30, 2026Dec30$10.00");
  });
});

describe("an expense a viewer opens", () => {
  it("is text with everyone's share, not a form", () => {
    const html = render({ ...groupBase, canEdit: false }, <ExpenseBody expense={groupBase.expenses[1]} />);
    expect(html).toMatch(/Tickets.*\$80\.00.*Bo.*Equally.*Ana.*\$40\.00.*Bo.*\$40\.00/);
    expect(html).toContain("Not counted in the balances");
    expect(controls(html)).toEqual([]);
  });
});

describe("the list of groups", () => {
  it("says which ones can only be viewed, before they are opened", () => {
    const summary = { id: "sheet-1", name: "Trip", shared: true };
    expect(renderToStaticMarkup(<HomeView groups={[{ ...summary, canEdit: false }]} />)).toContain("View only");
    expect(renderToStaticMarkup(<HomeView groups={[{ ...summary, canEdit: true }]} />)).not.toContain("View only");
  });
});

describe("the Recap", () => {
  const expenses = [1, 2, 3].map((i) => ({ ...groupBase.expenses[0], id: `r${i}`, date: `2026-0${i}-01` }));
  const group = { ...groupBase, expenses, canEdit: false } satisfies Group;
  const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

  // `useYou` knows nobody while rendering to text, so what a known person sees is tested in recap.test.ts.
  it("has the same figures as cards and on one page, and nothing personal for a viewer", () => {
    for (const onePage of [false, true]) {
      const text = words(render(group, <RecapBody startOnePage={onePage} />));
      expect(text).toContain("$150.00 across 3 expenses");
      for (const title of ["The biggest expenses", "What keeps coming up", "Settling up"]) expect(text).toContain(title);
      expect(text).toContain("Share a summary");
      expect(text).not.toMatch(/\byou(r)?\b/i);
      expect(text).not.toMatch(/Ana|\bBo\b/);
    }
  });

  it("is a friendly note, still with the periods, when there is little to tell", () => {
    const text = words(render({ ...group, expenses: expenses.slice(1) }, <RecapBody />));
    expect(text).toContain("at least three expenses");
    expect(text).toContain("All time");
    expect(text).not.toMatch(/Share a summary|across/);
  });
});

describe("what the tour points at", () => {
  // A step whose target is missing is left out silently, so a renamed one would go unnoticed.
  const stepsOn = (html: string, place: Place) =>
    presentSteps(tourSteps(place), (t: TargetId) => html.includes(`data-tour="${t}"`)).map((s) => s.id);
  const group = (canEdit: boolean, empty = false) => ({ page: "group", canEdit, empty }) as const;

  it("is all there on the list of groups", () => {
    const one = [{ id: "sheet-1", name: "Trip", shared: true, canEdit: true }];
    const home = (groups: typeof one) => renderToStaticMarkup(<HomeView groups={groups} />);
    expect(stepsOn(home([]), { page: "home", empty: true })).toEqual(["new-group", "home-data"]);
    expect(stepsOn(home(one), { page: "home", empty: false })).toEqual(["new-group", "open-group"]);
  });

  it("is all there in a group", () => {
    expect(stepsOn(render({ ...groupBase, canEdit: true }), group(true))).toEqual(
      ["people", "add-expense", "share", "sheet", "recap", "balances", "settle", "record", "expense"],
    );
    expect(stepsOn(render({ ...groupBase, canEdit: false }), group(false))).toEqual(
      ["viewer", "sheet", "recap", "balances", "settle", "expense"],
    );
    const shareless = render({ ...groupBase, canEdit: true, canShare: false });
    expect(stepsOn(shareless, group(true)).slice(2, 4)).toEqual(["link", "sheet"]);
  });

  it("is what a new group has", () => {
    const empty = { ...groupBase, canEdit: true, members: [], expenses: [], payments: [] };
    expect(stepsOn(render(empty), group(true, true))).toEqual(["people", "share", "sheet"]);
    const people = { ...empty, members: groupBase.members };
    expect(stepsOn(render(people), group(true, true))).toEqual(
      ["people", "add-expense", "share", "sheet"],
    );
    expect(stepsOn(render({ ...people, canEdit: false }), group(false, true))).toEqual(["viewer", "sheet"]);
  });
});

describe("what Share promises about access", () => {
  const person: Access = { id: "bo", type: "user", label: "Bo", email: "bo@example.com", role: "Can edit", removable: true, access: "edit" };
  const friends: Access = { ...person, id: "g", type: "group", label: "Everyone in the Google Group Friends" };
  const link: Access = { ...person, id: "any", type: "anyone", label: "Anyone with the link", email: undefined };
  const list = (access: Access[]) =>
    render({ ...groupBase, canEdit: true }, <AccessList access={access} onChanged={async () => {}} />);

  it("says the link gives nobody access only while that is true", () => {
    expect(list([person])).toContain("The link alone gives nobody access");
    const open = list([person, link]);
    expect(open).not.toContain("gives nobody access");
    expect(open).toContain("also open to anyone with the link");
  });

  it("doesn't promise that someone is out while they may have another way in", () => {
    expect(removalText(person, [person])).toContain("won't be able to open");
    expect(removalText(person, [person, friends])).not.toContain("won't be able to open");
  });

  it("sends people to Google Sheets only for what can't be changed in the list", () => {
    expect(list([person, friends])).not.toContain("open the Sheet");
    expect(removalText(person, [person, friends])).not.toContain("open the Sheet");
    expect(list([person, friends, link])).toContain("open the Sheet");
    expect(removalText(person, [person, link])).toContain("open the Sheet");
  });

  it("says that a Google Group is more than one person, before all of them lose access", () => {
    expect(removalText(friends, [person, friends])).toContain("whole Google Group");
    expect(list([person, friends])).toContain("Remove access for everyone in the Google Group Friends");
  });
});
