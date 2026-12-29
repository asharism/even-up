"use client";

import { CheckIcon } from "lucide-react";
import { useEffect, useState } from "react";

const listeners = new Set<(text: string) => void>();

/** Briefly confirms something that worked. Problems stay where they happened instead. */
export const notify = (text: string) => listeners.forEach((listener) => listener(text));

export function Notice() {
  const [notice, setNotice] = useState<{ text: string } | null>(null);

  useEffect(() => {
    const show = (text: string) => setNotice({ text });
    listeners.add(show);
    return () => {
      listeners.delete(show);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center text-sm md:bottom-6"
    >
      {notice && (
        <span className="flex max-w-full items-center gap-2 rounded-lg bg-primary px-4 py-2.5 font-medium text-primary-foreground shadow-lg">
          <CheckIcon className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{notice.text}</span>
        </span>
      )}
    </div>
  );
}
