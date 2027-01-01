import Link from "next/link";
import { RailTip } from "@/components/rail-tip";

export function EvenUpLogo({ showWord = true, className }: { showWord?: boolean; className?: string }) {
  const logo = (
    <Link
      href="/"
      aria-label={showWord ? undefined : "Even Up"}
      className={`flex items-center gap-2 rounded-md font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring pointer-coarse:min-h-11 ${className ?? ""}`}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 shrink-0">
        <rect width="24" height="24" rx="6" className="fill-primary" />
        <path
          d="M6 9h8M10 15h8"
          className="stroke-primary-foreground"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
      {showWord && <span>Even Up</span>}
    </Link>
  );
  return showWord ? logo : <RailTip label="Even Up" render={logo} />;
}