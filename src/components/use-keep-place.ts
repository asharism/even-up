"use client";

import { useLayoutEffect, useRef } from "react";
import { dialogOpen } from "@/components/use-remote";

const key = (place: string) => `even-up:place:${place}`;

function readPlace(place: string): number | null {
  try {
    const raw = sessionStorage.getItem(key(place));
    if (raw === null) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function writePlace(place: string, y: number) {
  try {
    sessionStorage.setItem(key(place), String(y));
  } catch {}
}

export function forgetPlace(place: string) {
  try {
    sessionStorage.removeItem(key(place));
  } catch {}
}

export function useKeepPlace(place: string) {
  const scrollY = useRef(readPlace(place) ?? 0);

  useLayoutEffect(() => {
    // The browser would do the same later, from what it remembers of a page that was still loading.
    window.history.scrollRestoration = "manual";
    window.scrollTo(0, scrollY.current);

    const onScroll = () => {
      if (dialogOpen()) return; // scroll lock can reset scrollY while a form is open
      scrollY.current = window.scrollY;
    };
    const persist = () => writePlace(place, scrollY.current);

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", persist);
    return () => {
      persist();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", persist);
    };
  }, [place]);
}