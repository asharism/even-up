"use client";

import { CircleHelpIcon } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { RailTip } from "@/components/rail-tip";
import { railButton } from "@/components/settings-menu";
import { Button } from "@/components/ui/button";
import { onRemember, recall, remember } from "@/lib/device";
import { type Place, presentSteps, stayOn, type Step, type TargetId, tourSteps } from "@/lib/tour";
import { cn } from "@/lib/utils";

// The header, the pages and the guide share no parent component, so they meet here.
const listeners = new Set<() => void>();
let place: Place | null = null;
let running = false;
let opener: HTMLElement | null = null;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const changed = () => listeners.forEach((listener) => listener());

/** "home": the part on the first screen was started, even if skipped, so a group still offers the rest. */
const answer = (value: "home" | "done") => {
  if (recall("product-tour") !== "done") remember("product-tour", value);
};

function start(from: HTMLElement) {
  answer(place?.page === "home" ? "home" : "done");
  opener = from;
  running = true;
  changed();
}

function stop() {
  running = false;
  changed();
}

/** Says what there is to point at. Leaving the page ends the tour. */
export function useTourPlace(next: Place) {
  const { page, empty } = next;
  const canEdit = next.page === "group" && next.canEdit;
  useEffect(() => {
    place = page === "home" ? { page, empty } : { page, empty, canEdit };
    changed();
  }, [page, empty, canEdit]);
  useEffect(
    () => () => {
      place = null;
      running = false;
      changed();
    },
    [],
  );
}

const usePlace = () => useSyncExternalStore(subscribe, () => place, () => null);

export function TourButton({ variant }: { variant: "rail" | "phone" }) {
  if (!usePlace()) return null;
  return (
    <RailTip
      label="Tour"
      render={
        <Button
          data-tour-button
          variant="ghost"
          className={cn("pointer-coarse:min-h-11", variant === "rail" && railButton)}
          onClick={(e) => start(e.currentTarget)}
        />
      }
    >
      <CircleHelpIcon className={variant === "rail" ? "size-5" : undefined} />
      <span className={variant === "rail" ? "folded:sr-only" : undefined}>Tour</span>
    </RailTip>
  );
}

/** Part of the page, so it never gets in the way. Shown until it is answered once on this device. */
export function TourOffer({ page }: { page: Place["page"] }) {
  const answered = useSyncExternalStore(onRemember, () => recall("product-tour"), () => "done");
  if (answered === "done" || (answered && page === "home")) return null;
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-muted/60 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">See how Even Up works</h2>
        <p className="text-sm text-muted-foreground">A short tour points out each part of this page.</p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button onClick={(e) => start(e.currentTarget)}>Start the tour</Button>
        <Button
          variant="ghost"
          onClick={() => {
            answer("done");
            // The button that had focus is gone.
            document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
          }}
        >
          Not now
        </Button>
      </div>
    </div>
  );
}

export function Tour() {
  const current = usePlace();
  const open = useSyncExternalStore(subscribe, () => running, () => false);
  return open && current && <Guide place={current} />;
}

const isVisible = (element: Element) => element.getClientRects().length > 0;

/** Some controls are there twice, one for phones and one for wide screens. */
const find = (target: TargetId) =>
  [...document.querySelectorAll(`[data-tour="${target}"]`)].find(isVisible);

const PAD = 6; // between the target and its ring
const GAP = 12; // around the caption

type View = { step: Step; number: number; steps: Step[]; spot: CSSProperties; caption: CSSProperties };

const CAPTION = 230; // about the room a caption likes to have
const TOP = 96; // a group's header while scrolled, and the month under it, cover this much
const BAR = 64; // and the bar at the bottom of a phone this much

/** Scrolls the target into view and works out where everything goes. */
function lookAt(target: Element, scroll: boolean): Pick<View, "spot" | "caption"> {
  const { innerWidth: width, innerHeight: height } = window;
  let box = target.getBoundingClientRect();
  // A long list runs off the bottom, with the caption above it. Anything else goes near the top.
  const long = box.height > height - CAPTION - 2 * PAD - GAP;
  const inBar = target.closest("[data-fixed]") !== null; // always in view, so there is nothing to scroll
  const floor = width < 768 ? height - BAR : height;
  const hidden = (window.scrollY > 0 && box.top < TOP) || (long ? box.top > height * 0.7 : box.bottom > floor);
  if (!inBar && (scroll || hidden)) {
    const top = long ? Math.min(CAPTION, height * 0.6) : TOP + PAD;
    window.scrollBy({ top: box.top - top, behavior: "instant" });
    box = target.getBoundingClientRect();
  }
  // Ends above the Add expense bar at the bottom of a phone screen, which is not part of the list.
  const bottom = long ? Math.min(box.bottom, Math.max(height - 80, box.top + 24)) : box.bottom;
  const above = box.top - PAD - GAP;
  const below = height - bottom - PAD - GAP;
  const wide = Math.min(352, width - 2 * GAP);
  const left = Math.min(Math.max(box.left + box.width / 2 - wide / 2, GAP), width - GAP - wide);
  return {
    spot: { top: box.top - PAD, left: box.left - PAD, width: box.width + 2 * PAD, height: bottom - box.top + 2 * PAD },
    caption: {
      left,
      width: wide,
      maxHeight: Math.max(above, below) - GAP,
      ...(below >= above ? { top: height - below } : { bottom: height - above }),
    },
  };
}

/**
 * A native modal dialog over the whole screen. The browser then keeps mouse, keyboard and screen
 * reader away from the page, so a highlighted control can't be pressed. It has no role attribute, so
 * the data behind it still refreshes (see use-remote).
 */
function Guide({ place }: { place: Place }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const wanted = useRef("");
  const [view, setView] = useState<View | null>(null);

  const go = (id: string) => {
    wanted.current = id; // the next frame shows it
  };

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    return () => {
      // Only once the dialog is gone can the page have focus again. Taking the offer removes it, so
      // there may be nothing to go back to.
      const buttons = document.querySelectorAll<HTMLElement>("[data-tour-button]");
      const back = opener && isVisible(opener) ? opener : [...buttons].find(isVisible);
      back?.focus();
    };
  }, []);

  // Watches every frame while open: that covers scrolling, rotation, and data or access changing.
  useEffect(() => {
    const all = tourSteps(place);
    let frame = 0;
    let shown = "";
    let last: unknown[] = [];
    const watch = () => {
      const steps = presentSteps(all, (target) => find(target) !== undefined);
      const step = stayOn(all, steps, wanted.current);
      if (!step) return stop();
      wanted.current = step.id;
      const target = step.targets.map(find).find((t) => t !== undefined)!;
      const now = [step.id, target, window.innerWidth, window.innerHeight];
      const next = { step, steps, number: steps.indexOf(step) + 1, ...lookAt(target, now.some((n, i) => n !== last[i])) };
      last = now;
      if (JSON.stringify(next) !== shown) {
        shown = JSON.stringify(next);
        setView(next);
      }
      frame = requestAnimationFrame(watch);
    };
    frame = requestAnimationFrame(watch);
    return () => cancelAnimationFrame(frame);
  }, [place]);

  // Reads each step aloud, also when the page changed and brought another one.
  const text = view?.step.text;
  useEffect(() => title.current?.focus({ preventScroll: true }), [text]);

  const next = view?.steps[view.number];
  return (
    <dialog
      ref={dialog}
      aria-labelledby="tour-title"
      className="fixed inset-0 m-0 size-full max-h-none max-w-none touch-none overflow-hidden bg-transparent text-sm text-popover-foreground outline-none backdrop:bg-transparent"
      onClose={stop} // Esc
    >
      {view && (
        <>
          <div
            data-spotlight
            style={view.spot}
            className="fixed rounded-lg shadow-[0_0_0_3px_var(--ring),0_0_0_6px_white,0_0_0_200vmax_rgb(0_0_0/0.6)]"
          />
          <div
            data-caption
            style={view.caption}
            className="fixed flex flex-col rounded-xl bg-popover shadow-lg ring-1 ring-foreground/10"
          >
            <div className="flex min-h-0 touch-pan-y flex-col gap-2 overflow-y-auto overscroll-contain p-4 pb-3">
              {/* Has focus on every step, so its description is read each time. The dialog's would be only once. */}
              <h2
                id="tour-title"
                ref={title}
                tabIndex={-1}
                aria-describedby="tour-text"
                className="flex flex-col gap-1 outline-none"
              >
                <span className="text-muted-foreground">
                  Step {view.number} of {view.steps.length}
                </span>{" "}
                <span className="text-base leading-snug font-medium">{view.step.title}</span>
              </h2>
              <p id="tour-text">{text}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2 px-4 pb-3">
              {next && (
                <Button variant="ghost" className="-ml-2.5" onClick={stop}>
                  Skip
                </Button>
              )}
              {view.number > 1 && (
                <Button variant="outline" className="ml-auto" onClick={() => go(view.steps[view.number - 2].id)}>
                  Back
                </Button>
              )}
              <Button className={view.number > 1 ? undefined : "ml-auto"} onClick={() => (next ? go(next.id) : stop())}>
                {next ? "Next" : "Done"}
              </Button>
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}
