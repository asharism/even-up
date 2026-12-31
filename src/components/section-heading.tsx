import { type ReactNode } from "react";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { dateParts, formatDate, today } from "@/lib/dates";

export const listRowClass =
  "-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring data-[popup-open]:bg-muted";

export function SectionHeading({ id, title, action }: { id?: string; title: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-10 items-center justify-between gap-2 border-b pb-2">
      <h2 id={id} tabIndex={id ? -1 : undefined} className="text-base font-semibold outline-none">
        {title}
      </h2>
      {action}
    </div>
  );
}

export function DateBlock({ date, label }: { date: string; label: "month" | "weekday" }) {
  const { month, day, year } = dateParts(date, today());
  const weekday =
    label === "weekday"
      ? new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`))
      : null;

  return (
    <span className="order-first w-15 shrink-0 text-center">
      <span className="sr-only">{formatDate(date)}</span>
      <span aria-hidden="true" className="flex flex-col whitespace-nowrap">
        <span className="text-xs font-medium text-muted-foreground">
          {label === "month" ? (year ? `${month} ${year}` : month) : weekday}
        </span>
        <span className="text-xl leading-6 font-semibold tabular-nums">{day}</span>
      </span>
    </span>
  );
}

export function NoRows({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon}</EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}