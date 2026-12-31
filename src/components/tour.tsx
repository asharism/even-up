"use client";

import { CircleHelpIcon } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { VISIBLE_AREA, VisibleArea } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { onRemember, recall, remember } from "@/lib/device";
import { tourSteps } from "@/lib/tour";

// The header, the pages and the dialog share no parent component, so they meet here.
const listeners = new Set<() => void>();
let isOpen = false;
let isViewer = false;
let opener: HTMLElement | null = null;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const changed = () => listeners.forEach((listener) => listener());

function setOpen(open: boolean) {
  isOpen = open;
  changed();
}

function openTour(from: HTMLElement) {
  opener = from;
  remember("tour", "seen");
  setOpen(true);
}

/** While someone looks at a group they can't change, the tour only tells them what they can do. */
export function useTourFor(viewer: boolean) {
  useEffect(() => {
    isViewer = viewer;
    changed();
    return () => {
      isViewer = false;
      changed();
    };
  }, [viewer]);
}

export function TourButton() {
  return (
    <Button id="tour" variant="ghost" size="icon" aria-label="Take the tour" onClick={(e) => openTour(e.currentTarget)}>
      <CircleHelpIcon />
    </Button>
  );
}

/** Part of the page, so it never gets in the way. Shown until it is answered once on this device. */
export function TourOffer() {
  const seen = useSyncExternalStore(onRemember, () => recall("tour") !== null, () => true);
  if (seen) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>New to Even Up?</h2>
        </CardTitle>
        <CardDescription>
          A short tour shows what it can do. You can open it any time with the ? at the top.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={(e) => openTour(e.currentTarget)}>
          Take the tour
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            remember("tour", "seen");
            document.querySelector<HTMLElement>("main h1")?.focus(); // the button that had focus is gone
          }}
        >
          No thanks
        </Button>
      </CardContent>
    </Card>
  );
}

export function Tour() {
  const open = useSyncExternalStore(subscribe, () => isOpen, () => false);
  const viewer = useSyncExternalStore(subscribe, () => isViewer, () => false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className={VISIBLE_AREA}
        initialFocus={() => document.getElementById("tour-step")}
        // Taking the offer removes it, so there may be nothing to go back to.
        finalFocus={() => (opener?.isConnected ? opener : document.getElementById("tour"))}
      >
        <VisibleArea />
        {/* The group may still be loading when the tour opens, so it can start over with the right steps. */}
        <Steps key={String(viewer)} viewer={viewer} />
      </DialogContent>
    </Dialog>
  );
}

function Steps({ viewer }: { viewer: boolean }) {
  const steps = tourSteps(viewer);
  const [index, setIndex] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  const { title, text, points } = steps[index];

  // Also when the steps start over for a viewer: the title that had focus is gone then.
  useEffect(() => document.getElementById("tour-step")?.focus(), []);

  const go = (next: number) => {
    flushSync(() => setIndex(next));
    body.current?.scrollTo(0, 0);
    // Reads the new step aloud, and keeps focus when Back goes away on the first one.
    document.getElementById("tour-step")?.focus();
  };

  return (
    <>
      <DialogHeader className="shrink-0 p-4 pr-12">
        <DialogTitle id="tour-step" aria-describedby="tour-text" tabIndex={-1} className="flex flex-col gap-2 outline-none">
          <span className="text-sm font-normal text-muted-foreground">
            Step {index + 1} of {steps.length}
          </span>{" "}
          <span>{title}</span>
        </DialogTitle>
      </DialogHeader>
      <div ref={body} id="tour-text" className="flex min-h-0 basis-72 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pb-4">
        <p>{text}</p>
        {points && (
          <dl className="flex flex-col gap-2">
            {points.map((point) => (
              <div key={point.term}>
                <dt className="font-medium">{point.term}</dt>
                <dd className="text-muted-foreground">{point.text}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <DialogFooter className="m-0 shrink-0 flex-row justify-end gap-2 px-4 py-3">
        {index > 0 && (
          <Button variant="outline" onClick={() => go(index - 1)}>
            Back
          </Button>
        )}
        <Button onClick={() => (index + 1 < steps.length ? go(index + 1) : setOpen(false))}>
          {index + 1 < steps.length ? "Next" : "Done"}
        </Button>
      </DialogFooter>
    </>
  );
}
