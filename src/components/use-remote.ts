"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthStatus } from "@/components/sign-in";
import { AppError } from "@/lib/errors";

/** Refreshing under an open dialog could remove the row it belongs to, and what was typed with it. */
export const dialogOpen = () => document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;

/**
 * Loads data from Google after signing in, when the window gets focus and on `reload`. A failed
 * refresh keeps the data already shown. `load` must be stable between renders.
 */
export function useRemote<T>(load: () => Promise<T>) {
  const status = useAuthStatus();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);
  // Share's access list never loads if the first fetch is skipped while its panel is opening on focus.
  const hadData = useRef(false);

  const reload = useCallback(async (): Promise<T | null> => {
    const request = ++latest.current;
    const isLatest = () => request === latest.current; // an older answer must not replace a newer one
    setLoading(true);
    try {
      const result = await load();
      if (isLatest()) {
        setData(result);
        setError(null);
        hadData.current = true;
      }
      return result;
    } catch (problem) {
      if (!(problem instanceof AppError)) console.error(problem);
      if (isLatest()) {
        setError(problem instanceof AppError ? problem : new AppError("Something went wrong in Even Up. Reload the page."));
      }
      return null;
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [load]);

  useEffect(() => {
    if (status !== "signed-in") return;
    const refresh = () => {
      if (dialogOpen() && hadData.current) return;
      void reload();
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [status, reload]);

  return { data, error, loading, reload };
}
