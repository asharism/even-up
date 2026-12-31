import { beforeEach, describe, expect, it, vi } from "vitest";

/** Moves later, like a browser, and tells the page about it. */
function fakeWindow() {
  const entries = ["/before", "/group"];
  let at = 1;
  const listeners: (() => void)[] = [];
  return {
    location: {
      get href() {
        return entries[at];
      },
    },
    addEventListener: (_: string, listener: () => void) => listeners.push(listener),
    history: {
      pushState: () => {
        entries.splice(at + 1, Infinity, entries[at]);
        at++;
      },
      go: (n: number) =>
        setTimeout(() => {
          at += n;
          listeners.forEach((l) => l());
        }, 5),
    },
    /** How many times Back can be pressed before the page is left. */
    depth: () => at - 1,
    goTo: (href: string) => entries.splice(at, Infinity, href),
  };
}

let page: ReturnType<typeof fakeWindow>;
let back: typeof import("./use-back");
const settle = () => vi.runAllTimers();
const pressBack = () => {
  page.history.go(-1);
  settle();
};

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  page = fakeWindow();
  vi.stubGlobal("window", page);
  back = await import("./use-back");
});

/** A dialog that leaves the list when it closes, as the hook does. */
function open(stays = () => false) {
  const dialog = { open: true, close: () => {} };
  const remove = back.addLayer(() => {
    if (stays()) return false;
    dialog.close();
    return true;
  });
  dialog.close = () => {
    dialog.open = false;
    remove();
  };
  settle();
  return dialog;
}

describe("the Back button with something open", () => {
  it("closes it, stays on the page, and leaves on the next press", () => {
    const dialog = open();
    pressBack();
    expect([dialog.open, page.location.href]).toEqual([false, "/group"]);
    pressBack();
    expect(page.location.href).toBe("/before");
  });

  // Otherwise every dialog ever closed would need another press before the page is left.
  it("leaves nothing behind when it was closed another way", () => {
    open().close();
    settle();
    expect([page.depth(), page.location.href]).toEqual([0, "/group"]);
  });

  it("closes the one on top first, and takes both back when they close together", () => {
    const below = open();
    const top = open();
    pressBack();
    expect([below.open, top.open]).toEqual([true, false]);
    const again = open();
    below.close();
    again.close();
    settle();
    expect(page.depth()).toBe(0);
  });

  // A form with typed text asks first. Back must keep working while it does.
  it("keeps one that won't close, however often it is pressed", () => {
    let typed = true;
    const dialog = open(() => typed);
    pressBack();
    pressBack();
    expect([dialog.open, page.location.href]).toEqual([true, "/group"]);
    typed = false;
    pressBack();
    expect([dialog.open, page.depth()]).toEqual([false, 0]);
  });

  // React does this to every effect in development.
  it("counts one that is removed and added again at once only once", () => {
    back.addLayer(() => true)();
    const dialog = open();
    expect(page.depth()).toBe(1);
    dialog.close();
    settle();
    expect(page.depth()).toBe(0);
  });

  it("lets another page take the place of the dialog that made it", () => {
    const dialog = open();
    back.leaveDialogs();
    page.goTo("/group-new");
    dialog.close();
    settle();
    expect(page.location.href).toBe("/group-new");
    pressBack();
    expect(page.location.href).toBe("/group");
  });
});
