"use client";

import { type RefObject, useEffect, useState } from "react";

/** True once the sentinel at the bottom of the title block has left the viewport upward. */
export function useScrolledPast(sentinelRef: RefObject<HTMLElement | null>) {
  const [past, setPast] = useState(false);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    let observer: IntersectionObserver | null = null;
    observer = new IntersectionObserver(
      ([entry]) => {
        const ratio = entry.intersectionRatio;
        if (ratio === 0 && entry.boundingClientRect.top < 0) setPast(true);
        else if (ratio === 1) setPast(false);
        // Between 0 and 1 keep the last value so the bar doesn't flicker at the threshold.
      },
      { threshold: [0, 1] },
    );
    observer.observe(el);
    return () => observer?.disconnect();
  }, [sentinelRef]);

  return past;
}