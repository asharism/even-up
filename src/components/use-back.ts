"use client";

import { useEffect, useEffectEvent } from "react";

/*
 * Lets the browser's Back button close an open dialog instead of leaving the page. While dialogs are open
 * the history has extra entries with the same address, one for each dialog and a spare. Dialogs only join
 * or leave the list; `sync` then makes the history match, because several can close at once and the browser
 * goes back later, not at once.
 *
 * Browsers skip entries that a page adds without the user doing anything on it, and pressing Back doesn't
 * count. So after Back nothing is added until the user touches the page or a key. The spare covers a second
 * Back before that, which would otherwise leave the page and lose what was typed.
 */
type Layer = { back: () => boolean };

let layers: Layer[] = [];
let entries = 0; // ours, on top of the page's own
let address = ""; // of the page they belong to
let used = true; // since Back was last pressed
let whenBack: (() => void) | null = null; // we asked the browser to go back, and it hasn't yet
let listening = false;

function sync() {
  if (whenBack) return;
  if (window.location.href !== address) entries = 0; // another page: ours are behind it
  address = window.location.href;
  const wanted = layers.length && layers.length + 1;
  if (used) while (entries < wanted) window.history.pushState({ dialogs: ++entries }, "");
  if (entries > wanted) void goBack(entries - wanted);
}

function goBack(count: number) {
  entries -= count;
  return new Promise<void>((resolve) => {
    whenBack = resolve;
    window.history.go(-count);
  });
}

function onPopState() {
  if (whenBack) {
    whenBack();
    whenBack = null;
  } else {
    used = false;
    if (window.location.href === address) {
      const before = entries;
      entries = window.history.state?.dialogs ?? 0; // not one less: the browser may have skipped some
      const top = entries < before ? layers.at(-1) : undefined;
      if (top?.back()) layers = layers.filter((l) => l !== top);
    }
  }
  setTimeout(sync);
}

// Browsers don't count these either.
const IGNORED = ["Escape", "Alt", "Control", "Meta", "Shift"];

function onUse(event: Event) {
  if (used || IGNORED.includes((event as KeyboardEvent).key)) return;
  used = true;
  setTimeout(sync);
}

function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener("popstate", onPopState);
  window.addEventListener("pointerup", onUse, true);
  window.addEventListener("keydown", onUse, true);
}

/** Adds an open dialog. `back` closes it and returns true, or returns false when it stays open. */
export function addLayer(back: () => boolean) {
  listen();
  const layer = { back };
  layers.push(layer);
  setTimeout(sync);
  return () => {
    layers = layers.filter((l) => l !== layer);
    setTimeout(sync);
  };
}

export function useBack(open: boolean, back: () => boolean) {
  const onBack = useEffectEvent(back);
  useEffect(() => (open ? addLayer(() => onBack()) : undefined), [open]);
}

/** For a dialog that ends on another page: wait for this first, so Back from there skips the dialog. */
export async function leaveDialogs() {
  layers = [];
  if (entries > 0) await goBack(entries);
}
