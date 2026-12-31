import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ExpenseBody } from "@/components/expense-dialog";
import { GroupView } from "@/components/group-view";
import { HomeView } from "@/components/home-view";
import { GroupContext } from "@/components/use-group";
import type { Group } from "@/lib/store";

vi.stubGlobal("window", { location: { origin: "https://even-up.example" } });

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {} }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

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
    </GroupContext>,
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
    // Everything a viewer can press. Anything else here needs a reason why Google wouldn't refuse it.
    expect(controls(html)).toEqual([
      expect.stringMatching(/^button:Dinner/),
      "button:Fewer payments",
      "button:Refresh",
      expect.stringMatching(/^button:Tickets.*On hold/),
      "button:Who owes whom",
      "link:All groups",
      "link:Open in Google Sheets",
    ]);
  });

  it("still shows edit and share controls to someone who can make changes", () => {
    const html = render(editor);
    expect(html).toContain("Add expense");
    expect(html).toContain("Record payment");
    expect(html).toContain("Share and email them");
  });
});

describe("a row in the lists", () => {
  // Shares and the split are only on the opened expense, or the row grows a third line again.
  it.each([["an editor", true], ["a viewer", false]])("has two lines and the full date for %s", (_, canEdit) => {
    vi.setSystemTime("2026-12-31T12:00:00");
    const html = render({ ...groupBase, canEdit });
    vi.useRealTimers();
    expect(controls(html).find((c) => c.startsWith("button:Tickets"))).toBe(
      "button:Tickets On holdBo paidDec 29, 2026Dec29$80.00",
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
