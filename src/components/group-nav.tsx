"use client";

import {
  FileSpreadsheetIcon,
  PlusIcon,
  ReceiptIcon,
  ScaleIcon,
  UserPlusIcon,
  UsersIcon,
} from "lucide-react";
import { type ReactNode } from "react";
import { ExpenseDialog } from "@/components/expense-dialog";
import { RailTip } from "@/components/rail-tip";
import { useGroup } from "@/components/use-group";
import { shareTarget, type TargetId, tourTarget } from "@/lib/tour";
import { cn } from "@/lib/utils";

export function jumpToBalances() {
  window.scrollTo(0, 0);
  const heading = document.getElementById("balances");
  // Warnings above it can fill a phone.
  if (heading && heading.getBoundingClientRect().top > window.innerHeight / 2) heading.scrollIntoView();
  heading?.focus({ preventScroll: true });
}

export function jumpToExpenses() {
  document.getElementById("expenses")?.scrollIntoView({ block: "start" });
  document.getElementById("expenses")?.focus({ preventScroll: true });
}

type Panel = "people" | "share";

type Props = {
  variant: "rail" | "slim" | "bar" | "compact";
  isNew: boolean;
  inExpenses: boolean;
  onOpenPanel: (panel: Panel, opener: HTMLElement) => void;
};

export function GroupNav({ variant, isNew, inExpenses, onOpenPanel }: Props) {
  const { group } = useGroup();
  const { canEdit, members } = group;
  const viewer = !canEdit;
  const showAdd = canEdit && members.length > 0;
  const balancesCurrent = !isNew && !inExpenses;
  const expensesCurrent = inExpenses;
  const iconSize = variant === "rail" ? "size-4" : "size-5";

  const jumpItems = [
    !isNew && {
      key: "balances",
      label: "Balances",
      icon: <ScaleIcon className={iconSize} aria-hidden="true" />,
      href: "#balances",
      current: balancesCurrent,
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        e.preventDefault();
        jumpToBalances();
      },
    },
    {
      key: "expenses",
      label: "Expenses",
      icon: <ReceiptIcon className={iconSize} aria-hidden="true" />,
      href: "#expenses",
      current: expensesCurrent,
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        e.preventDefault();
        jumpToExpenses();
      },
    },
  ].filter(Boolean) as {
    key: string;
    label: string;
    icon: ReactNode;
    href: string;
    current: boolean;
    onClick: (e: React.MouseEvent<HTMLElement>) => void;
  }[];

  const panelItems = [
    !isNew && {
      key: "people",
      label: "People",
      icon: <UsersIcon className={iconSize} aria-hidden="true" />,
      panel: "people" as const,
    },
    {
      key: "share",
      label: viewer ? "Sheet" : "Share",
      icon: viewer ? (
        <FileSpreadsheetIcon className={iconSize} aria-hidden="true" />
      ) : (
        <UserPlusIcon className={iconSize} aria-hidden="true" />
      ),
      panel: "share" as const,
    },
  ].filter(Boolean) as { key: string; label: string; icon: ReactNode; panel: Panel }[];

  if (variant === "bar") {
    return (
      <div className="flex items-stretch justify-around gap-1">
        {jumpItems.map((item) => (
          <NavItem
            key={item.key}
            variant="bar"
            as="a"
            href={item.href}
            label={item.label}
            icon={item.icon}
            current={item.current}
            onClick={item.onClick}
          />
        ))}
        {showAdd && (
          <ExpenseDialog
            trigger={
              <button
                type="button"
                className="flex h-11 min-w-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl bg-primary px-3 text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
                aria-label="Add expense"
                {...tourTarget("add-expense")}
              />
            }
          >
            <PlusIcon className="size-5" />
            <span className="text-[11px] font-medium">Add</span>
          </ExpenseDialog>
        )}
        {panelItems.map((item) => (
          <NavItem
            key={item.key}
            variant="bar"
            as="button"
            label={item.label}
            icon={item.icon}
            onClick={(e) => onOpenPanel(item.panel, e.currentTarget)}
            target={item.key === "people" ? "people" : shareTarget(group)}
          />
        ))}
      </div>
    );
  }

  const showShare = variant !== "compact";

  return (
    <>
      {jumpItems.map((item) => (
        <NavItem
          key={item.key}
          variant={variant}
          as="a"
          href={item.href}
          label={item.label}
          icon={item.icon}
          current={item.current}
          onClick={item.onClick}
        />
      ))}
      {panelItems
        .filter((item) => showShare || item.key !== "share")
        .map((item) => (
          <NavItem
            key={item.key}
            variant={variant}
            as="button"
            label={item.label}
            icon={variant === "compact" ? undefined : item.icon}
            onClick={(e) => onOpenPanel(item.panel, e.currentTarget)}
          />
        ))}
    </>
  );
}

function NavItem({
  variant,
  as,
  href,
  label,
  icon,
  current,
  target,
  onClick,
}: {
  variant: "rail" | "slim" | "bar" | "compact";
  as: "a" | "button";
  href?: string;
  label: string;
  icon?: ReactNode;
  current?: boolean;
  target?: TargetId;
  onClick: (e: React.MouseEvent<HTMLElement>) => void;
}) {
  const className = cn(
    variant === "bar" &&
      "flex h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring",
    variant === "slim" &&
      "flex w-full flex-col items-center justify-center gap-0.5 rounded-md px-1 py-2 text-[11px] font-medium outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring pointer-coarse:min-h-11",
    variant === "rail" &&
      "flex w-full items-center gap-2 rounded-md py-1.5 pl-3 pr-2 text-sm text-muted-foreground outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring pointer-coarse:min-h-11 folded:min-h-9 folded:justify-center folded:px-0",
    variant === "compact" && "inline-flex h-9 items-center rounded-md pointer-coarse:h-11 px-2 text-sm lg:px-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring",
    current && "font-medium text-primary",
  );

  const body =
    variant === "compact" ? (
      label
    ) : (
      <>
        {icon}
        {variant === "rail" ? <span className="folded:sr-only">{label}</span> : label}
      </>
    );

  const props = { className, onClick, children: body, ...(target && tourTarget(target)) };
  const item =
    as === "a" ? (
      <a href={href} aria-current={current ? "true" : undefined} {...props} />
    ) : (
      <button type="button" {...props} />
    );
  return variant === "rail" ? <RailTip label={label} render={item} /> : item;
}
