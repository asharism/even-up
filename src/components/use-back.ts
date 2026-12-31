"use client";

import { useEffect, useEffectEvent } from "react";

/*
 * Lets the browser's Back button close an open dialog instead of leaving the page. Each open dialog has
 * one entry in the browser's history, with the same address. Dialogs only join or leave the list; `sync`
 * then makes the history match, because several can close at once and the browser goes back later, not at
 * once.
 */
type Layer = { back: () => boolean };

let layers: Layer[] = [];
let entries = 0; // ours, on top of the page's own
let address = ""; // of the page they belong to
let goingBack = false; // we asked the browser to, and it hasn't yet
let listening = false;

function sync() {
  if (goingBack) return;
  if (window.location.href !== address) entries = 0; // another page: ours are behind it
  address = window.location.href;
  for (; entries < layers.length; entries++) window.history.pushState(null, "");
  if (entries > layers.length) {
    goingBack = true;
    window.history.go(layers.length - entries);
    entries = layers.length;
  }
}

function onPopState() {
  if (goingBack) {
    goingBack = false;
  } else if (entries > 0 && window.location.href === address) {
    entries--;
    // One that stays open gets its entry back from sync.
    if (layers.at(-1)?.back()) layers.pop();
  }
  setTimeout(sync);
}

/** Adds an open dialog. `back` closes it and returns true, or returns false when it stays open. */
export function addLayer(back: () => boolean) {
  if (!listening) window.addEventListener("popstate", onPopState);
  listening = true;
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

/** For a dialog that ends on another page, right before `router.replace`: that page takes its entry. */
export function leaveDialogs() {
  layers = [];
  entries = 0;
}
