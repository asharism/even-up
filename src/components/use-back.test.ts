import { beforeEach, describe, expect, it, vi } from "vitest";

/** Moves later, like a browser, and skips entries that were added without the user touching the page. */
function fakeWindow() {
  type Entry = { href: string; skip: boolean; state: unknown };
  const entries: Entry[] = ["/before", "/group"].map((href) => ({ href, skip: false, state: null }));
  let at = 1;
  let touched = true;
  const listeners: Record<string, ((event: object) => void)[]> = {};
  const emit = (type: string, event = {}) => listeners[type]?.forEach((l) => l(event));
  const move = (to: number) =>
    setTimeout(() => {
      at = to;
      touched = false;
      emit("popstate");
    }, 5);
  return {
    location: {
      get href() {
        return entries[at].href;
      },
    },
    addEventListener: (type: string, listener: (event: object) => void) => (listeners[type] ??= []).push(listener),
    history: {
      get state() {
        return entries[at].state;
      },
      pushState: (state: unknown) => {
        entries[at].skip = !touched;
        entries.splice(++at, Infinity, { href: entries[at - 1].href, skip: false, state });
      },
      go: (n: number) => move(at + n),
    },
    pressBack: () => {
      let to = at - 1;
      while (to > 0 && entries[to].skip) to--;
      move(to);
      vi.runAllTimers();
    },
    touch: () => {
      touched = true;
      emit("pointerup");
      vi.runAllTimers();
    },
    /** Closes dialogs, but to a browser it isn't using the page. */
    pressEscape: () => {
      emit("keydown", { key: "Escape" });
      vi.runAllTimers();
    },
    /** How many of our entries are on top of the page. */
    depth: () => at - 1,
    goTo: (href: string) => entries.splice(++at, Infinity, { href, skip: false, state: null }),
  };
}

let page: ReturnType<typeof fakeWindow>;
let back: typeof import("./use-back");
const settle = () => vi.runAllTimers();
const pressBack = () => page.pressBack();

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
    page.touch();
    const again = open();
    below.close();
    again.close();
    settle();
    expect(page.depth()).toBe(0);
  });

  // A form with typed text opens a question, and Back means "keep editing" there. Entries added after the
  // first press would be skipped by the second, which would leave the page and lose the text.
  it("keeps typed text through two presses in a row, and again once the page is touched", () => {
    const question: ReturnType<typeof open>[] = [];
    const form = open(() => {
      setTimeout(() => question.push(open()));
      return true;
    });
    for (const round of [1, 2]) {
      pressBack();
      expect(question.at(-1)?.open).toBe(true);
      pressBack();
      expect([question.length, question.at(-1)?.open, form.open, page.location.href]).toEqual([round, false, true, "/group"]);
      page.touch();
    }
    form.close();
    settle();
    expect(page.depth()).toBe(0);
  });

  // Escape answers the question too. Entries added then would be skipped, and the count would be wrong.
  it("stays on the page when the question is answered with Escape", () => {
    const question: ReturnType<typeof open>[] = [];
    const form = open(() => {
      setTimeout(() => question.push(open()));
      return true;
    });
    pressBack();
    page.pressEscape();
    question[0].close();
    settle();
    pressBack();
    expect([question.at(-1)?.open, page.location.href]).toEqual([true, "/group"]);
    question.at(-1)?.close();
    form.close();
    settle();
    expect(page.location.href).toBe("/group");
  });

  // React does this to every effect in development.
  it("counts one that is removed and added again at once only once", () => {
    back.addLayer(() => true)();
    const dialog = open();
    dialog.close();
    settle();
    expect([page.depth(), page.location.href]).toEqual([0, "/group"]);
  });

  it("is not in the way of Back from the page a dialog led to", async () => {
    const dialog = open();
    const left = back.leaveDialogs();
    settle();
    await left;
    page.goTo("/new-group");
    dialog.close();
    settle();
    expect(page.location.href).toBe("/new-group");
    pressBack();
    expect([page.location.href, page.depth()]).toEqual(["/group", 0]);
  });
});
