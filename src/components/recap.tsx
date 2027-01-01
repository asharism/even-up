"use client";

import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { RECAP_AREA, RecapShare } from "@/components/recap-share";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { leaveDialogs } from "@/components/use-back";
import { useGroup } from "@/components/use-group";
import { useYou } from "@/components/use-you";
import { formatDate, today } from "@/lib/dates";
import { auth } from "@/lib/google/auth";
import { formatCents } from "@/lib/money";
import { buildRecap, countOf, defaultPeriod, type Period, type RecapCard } from "@/lib/recap";
import { cn } from "@/lib/utils";
import { yourBalance } from "@/lib/you";

export function RecapPanel({
  open,
  onOpenChange,
  finalFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus: () => HTMLElement | undefined;
}) {
  const { group } = useGroup();
  // The open panel is in the address, which outlasts a sign-out. It must not open for the next person.
  useEffect(() => {
    const session = auth.getSession();
    return () => {
      if (auth.getSession() === session || new URL(window.location.href).searchParams.get("panel") !== "recap") return;
      void leaveDialogs().then(() => {
        const url = new URL(window.location.href);
        url.searchParams.delete("panel");
        window.history.replaceState(null, "", url);
      });
    };
  }, []);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent finalFocus={finalFocus} initialFocus={() => document.getElementById("recap-cards")} className={RECAP_AREA}>
        <DialogHeader className="shrink-0 gap-1 px-5 pt-5 pr-14">
          <DialogTitle className="text-lg">Recap</DialogTitle>
          <DialogDescription className="truncate">{group.name}</DialogDescription>
        </DialogHeader>
        <RecapBody />
      </DialogContent>
    </Dialog>
  );
}

const PERIODS: Period[] = ["this-year", "last-year", "all"];

export function RecapBody({ startOnePage = false }: { startOnePage?: boolean }) {
  const { group } = useGroup();
  const { you } = useYou();
  // Kept from when it opened, so that midnight can't change the year under it.
  const [now] = useState(today);
  const [period, setPeriod] = useState(() => defaultPeriod(group, now));
  const [onePage, setOnePage] = useState(startOnePage);
  const recap = buildRecap(group, you, period, now);
  const year = Number(now.slice(0, 4));
  const names = { "this-year": String(year), "last-year": String(year - 1), all: "All time" };
  const share = <RecapShare recap={recap} />;
  const notes = recap.notes.map((note) => <p key={note}>{note}</p>);

  return (
    <>
      <div className="flex shrink-0 flex-col gap-2 px-5 pt-3 pb-3">
        <div className="flex items-center justify-between gap-3">
          <ToggleGroup
            aria-label="Period"
            variant="outline"
            spacing={0}
            value={[period]}
            onValueChange={([next]) => {
              if (next) setPeriod(next as Period);
            }}
          >
            {PERIODS.map((p) => (
              <ToggleGroupItem key={p} value={p} className="aria-pressed:bg-primary aria-pressed:text-primary-foreground">
                {names[p]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {recap.cards.length > 0 && (
            <Button variant="ghost" className="-mr-2.5" onClick={() => setOnePage(!onePage)}>
              {onePage ? "Show as cards" : "All on one page"}
            </Button>
          )}
        </div>
        {recap.label !== names[period] && <p className="text-muted-foreground">Expenses from {recap.label}</p>}
      </div>

      {recap.cards.length === 0 ? (
        <div id="recap-cards" tabIndex={-1} className="flex flex-1 flex-col justify-center gap-2 px-8 pb-20 text-center outline-none">
          <p className="text-xl font-semibold text-balance">Not much to look back on yet</p>
          <p className="text-muted-foreground text-balance">
            A recap needs at least three expenses. {period === "all" ? "Come back when there are more." : "Try another period."}
          </p>
          <div className="text-muted-foreground">{notes}</div>
        </div>
      ) : onePage ? (
        <div id="recap-cards" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 outline-none">
          {recap.cards.map((card) => (
            <section key={card.id} aria-labelledby={`recap-${card.id}`} className="flex flex-col gap-3 border-t py-6 first:border-t-0 first:pt-2">
              <h3 id={`recap-${card.id}`} className="text-base font-medium">
                {title(card)}
              </h3>
              <Body card={card} />
            </section>
          ))}
          <div className="flex flex-col gap-1 border-t py-4 text-muted-foreground empty:hidden">{notes}</div>
          {share}
        </div>
      ) : (
        <Cards
          key={period}
          items={recap.cards.map((card, i) => ({
            id: card.id,
            title: title(card),
            body: (
              <>
                <Body card={card} big />
                {card.id === "total" && <div className="mt-auto pt-6 text-sm opacity-85">{notes}</div>}
                {i === recap.cards.length - 1 && <div className="mt-auto pt-6">{share}</div>}
              </>
            ),
          }))}
        />
      )}
    </>
  );
}

function Cards({ items }: { items: { id: RecapCard["id"]; title: string; body: ReactNode }[] }) {
  const track = useRef<HTMLDivElement>(null);
  const settled = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [current, setAt] = useState(0);
  const at = Math.min(current, items.length - 1); // a refresh can leave fewer cards
  useEffect(() => () => clearTimeout(settled.current), []);

  const show = (next: number) => {
    // A card out of view can't keep the focus, and without it the arrow keys would stop.
    if (next !== at && document.activeElement?.closest("#recap-cards > *")) track.current!.focus({ preventScroll: true });
    setAt(next);
  };
  const go = (to: number) => {
    const next = Math.min(Math.max(to, 0), items.length - 1);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    show(next);
    track.current!.scrollTo({ left: next * track.current!.clientWidth, behavior: reduced ? "instant" : "smooth" });
  };

  const step = { ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>;
  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onKeyDown={(e: KeyboardEvent) => {
        // Also hears the dialog for sharing, which isn't inside it on the page.
        if (!step[e.key] || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return; // Alt or Cmd is the browser's Back
        if (!e.currentTarget.contains(e.target as Node)) return;
        e.preventDefault();
        go(at + step[e.key]);
      }}
    >
      <div
        id="recap-cards"
        ref={track}
        role="group"
        aria-label="Cards"
        tabIndex={0}
        onScroll={() => {
          // Swiping ends on a card, which is the current one once nothing moves.
          clearTimeout(settled.current);
          settled.current = setTimeout(() => {
            const el = track.current;
            if (el) show(Math.round(el.scrollLeft / el.clientWidth));
          }, 120);
        }}
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain outline-none [scrollbar-width:none] focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {items.map((item, i) => (
          <div key={item.id} inert={i !== at} className="w-full shrink-0 snap-center snap-always p-5 pt-1">
            <section
              aria-labelledby={`recap-${item.id}`}
              className={cn(
                "flex h-full flex-col gap-6 overflow-y-auto rounded-2xl p-6 short:gap-4 short:p-4",
                item.id === "total" ? "bg-primary text-primary-foreground" : "bg-sidebar-accent",
              )}
            >
              <h3 id={`recap-${item.id}`} className="text-lg font-medium">
                {item.title}
              </h3>
              {item.body}
            </section>
          </div>
        ))}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-5">
        {/* Not `disabled` at either end: the focus would be lost, and the arrow keys with it. */}
        <Button variant="outline" aria-disabled={at === 0} className="aria-disabled:opacity-40" onClick={() => go(at - 1)}>
          <ArrowLeftIcon data-icon="inline-start" />
          Back
        </Button>
        <p className="text-muted-foreground tabular-nums">
          <span aria-hidden="true">
            {at + 1} of {items.length}
          </span>
          <span role="status" className="sr-only">{`Card ${at + 1} of ${items.length}: ${items[at].title}`}</span>
        </p>
        <Button aria-disabled={at === items.length - 1} className="aria-disabled:opacity-40" onClick={() => go(at + 1)}>
          Next
          <ArrowRightIcon data-icon="inline-end" />
        </Button>
      </div>
    </div>
  );
}

function title(card: RecapCard): string {
  switch (card.id) {
    case "total":
      return card.yours === null ? "The big picture" : "Your share";
    case "biggest":
      return "The biggest expenses";
    case "covered":
      return "What you covered";
    case "busiest":
      return `The busiest ${card.unit}`;
    case "repeats":
      return "What keeps coming up";
    case "payments":
      return "Settling up";
    case "today":
      return "Where things stand today";
  }
}

const Headline = ({ big, children }: { big: boolean; children: ReactNode }) => (
  <p className={cn("font-semibold tracking-tight break-words tabular-nums", big ? "text-[2.75rem] leading-tight" : "text-2xl")}>{children}</p>
);

/** The same for a card and for the one page; `big` only changes sizes. */
function Body({ card, big = false }: { card: RecapCard; big?: boolean }) {
  const text = big ? "text-lg" : "text-base";
  switch (card.id) {
    case "total":
      return (
        <div className={cn("flex flex-col gap-2", big && "my-auto")}>
          <Headline big={big}>{formatCents(card.yours ?? card.cents)}</Headline>
          <p className={text}>
            {card.yours === null ? "across" : `of ${formatCents(card.cents)} across`} {countOf(card.count, "expense")}
          </p>
        </div>
      );
    case "biggest":
      return (
        <ol className={cn("flex flex-col", big ? "gap-5 short:gap-3" : "gap-3")}>
          {card.expenses.map((e) => (
            <li key={e.id} className="flex flex-col gap-1.5">
              <div className="flex items-baseline gap-3">
                <span className="line-clamp-2 min-w-0 flex-1 text-base font-medium break-words">{e.description}</span>{" "}
                <span className="text-base font-semibold tabular-nums">{formatCents(e.cents)}</span>
              </div>{" "}
              <div className="flex items-baseline justify-between gap-3 text-foreground/75">
                <span>{formatDate(e.date)}</span>{" "}
                {e.yours !== null && <span>{e.yours === 0 ? "You had no part" : `Your part ${formatCents(e.yours)}`}</span>}
              </div>
              <Bar of={card.expenses[0].cents} parts={[[e.yours ?? e.cents, "bg-primary"], [e.yours === null ? 0 : e.cents - e.yours, "bg-primary/35"]]} />
            </li>
          ))}
        </ol>
      );
    case "covered":
      return (
        <div className={cn("flex flex-col gap-6", big && "my-auto")}>
          <div className="flex flex-col gap-1">
            <Headline big={big}>{formatCents(card.paid)}</Headline>
            <p className={text}>paid up front</p>
          </div>
          <Bar of={card.paid} parts={[[card.own, "bg-primary"], [card.others, "bg-primary/35"]]} />
          <dl className={cn("flex flex-col gap-2", text)}>
            <Line name="Your share of it" color="bg-primary" cents={card.own} />
            <Line name="Covered for others" color="bg-primary/35" cents={card.others} />
          </dl>
        </div>
      );
    case "busiest": {
      const top = Math.max(...card.bars.map((b) => b.cents));
      return (
        <div className={cn("flex flex-col gap-6", big && "my-auto")}>
          <div className="flex flex-col gap-2">
            <Headline big={big}>{card.label}</Headline>
            <p className={text}>
              {formatCents(card.cents)} across {countOf(card.count, "expense")}
            </p>
          </div>
          <div aria-hidden="true" className={cn("flex items-end gap-px border-b border-foreground/30", big ? "h-36" : "h-16")}>
            {card.bars.map((b, i) => (
              <span
                key={i}
                className={cn("min-w-0 flex-1 rounded-t-sm", b.top ? "bg-primary" : "bg-primary/35")}
                style={{ height: `${(b.cents / top) * 100}%` }}
              />
            ))}
          </div>
        </div>
      );
    }
    case "repeats":
      return (
        <ul className={cn("flex flex-col", big ? "my-auto gap-6 short:gap-3" : "gap-3")}>
          {card.items.map((item) => (
            <li key={item.description} className="flex items-baseline gap-3">
              <span className="min-w-0 flex-1">
                <span className={cn("line-clamp-2 font-semibold break-words", big ? "text-xl" : "text-base")}>{item.description}</span>{" "}
                <span className="text-foreground/75">{item.count} times</span>
              </span>{" "}
              <span className={cn("font-medium tabular-nums", text)}>{formatCents(item.cents)}</span>
            </li>
          ))}
        </ul>
      );
    case "payments":
      return (
        <div className={cn("flex flex-col gap-2", big && "my-auto")}>
          <Headline big={big}>{formatCents(card.cents)}</Headline>
          <p className={text}>settled in {countOf(card.count, "payment")} between people in the group</p>
        </div>
      );
    case "today":
      return (
        <div className={cn("flex flex-col gap-2", big && "my-auto")}>
          <Headline big={big}>{yourBalance(card.cents)}</Headline>
          <p className={text}>as of today, from everything in the group so far</p>
          {card.notes.map((note) => (
            <p key={note} className="text-foreground/75">
              {note}
            </p>
          ))}
        </div>
      );
  }
}

/** Only repeats what the text says. */
function Bar({ of, parts }: { of: number; parts: [cents: number, color: string][] }) {
  return (
    <div aria-hidden="true" className="flex h-2 short:hidden">
      {parts.map(([cents, color]) => (
        <span key={color} className={cn("first:rounded-l-full last:rounded-r-full", color)} style={{ width: `${(cents / of) * 100}%` }} />
      ))}
    </div>
  );
}

function Line({ name, color, cents }: { name: string; color: string; cents: number }) {
  return (
    <div className="flex items-center gap-2">
      <dt className="flex flex-1 items-center gap-2">
        <span aria-hidden="true" className={cn("size-3 rounded-full", color)} />
        {name}
      </dt>
      <dd className="font-semibold tabular-nums">{formatCents(cents)}</dd>
    </div>
  );
}
