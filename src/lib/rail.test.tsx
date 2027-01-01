// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/" }));

let saved: Map<string, string>;
const html = document.documentElement;

beforeEach(() => {
  saved = new Map();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  });
});
afterEach(() => {
  document.body.innerHTML = "";
  delete html.dataset.rail;
});

/** What a page load does: the script before anything is drawn, then the app with nothing in memory. */
async function load() {
  delete html.dataset.rail;
  vi.resetModules();
  const { RAIL_SCRIPT } = await import("./rail");
  new Function(RAIL_SCRIPT)();
  const beforeReact = html.dataset.rail;
  const { AppFrame } = await import("@/components/app-frame");
  const { GroupsContext } = await import("@/components/use-groups");
  const groups = { data: null, error: null, loading: false, reload: async () => null };
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(<GroupsContext value={groups}><AppFrame>page</AppFrame></GroupsContext>));
  const toggle = document.querySelector<HTMLElement>('[aria-label="Sidebar"]')!;
  return { beforeReact, toggle, leave: () => act(() => root.unmount()) };
}

describe("the rail", () => {
  it("starts with only icons when nothing was chosen", async () => {
    const { beforeReact, toggle } = await load();
    expect(beforeReact).toBeUndefined(); // the styles fold it unless this says "open"
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("remembers the choice, and applies it before the page is drawn so nothing jumps", async () => {
    const first = await load();
    act(() => first.toggle.click());
    expect(first.toggle.getAttribute("aria-expanded")).toBe("true");
    expect(html.dataset.rail).toBe("open");
    first.leave();

    const second = await load();
    expect(second.beforeReact).toBe("open");
    expect(second.toggle.getAttribute("aria-expanded")).toBe("true");
    act(() => second.toggle.click());
    second.leave();

    const third = await load();
    expect(third.beforeReact).toBeUndefined();
    expect(third.toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("still loads where the browser blocks storage", async () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); } });
    expect((await load()).toggle.getAttribute("aria-expanded")).toBe("false");
  });
});

it("tells groups apart by two characters, also with emoji", async () => {
  const { initials } = await import("./rail");
  expect(["Lake cabin", "  lake house weekend", "Rome", "🏕️ Camping"].map(initials)).toEqual(["LC", "LH", "R", "🏕C"]);
});
