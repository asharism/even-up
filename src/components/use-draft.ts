"use client";

import { useState } from "react";

const drafts = new Map<string, string>();

/** Text for a field in a panel, which is still there when the panel is closed and opened again. */
export function useDraft(key: string) {
  const [value, setValue] = useState(() => drafts.get(key) ?? "");
  const set = (next: string | ((current: string) => string)) => {
    // Kept here first: saving may finish after the panel was closed.
    const text = typeof next === "string" ? next : next(drafts.get(key) ?? "");
    drafts.set(key, text);
    setValue(text);
  };
  return [value, set] as const;
}
