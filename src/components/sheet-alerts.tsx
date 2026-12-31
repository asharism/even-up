"use client";

import { EyeIcon, TriangleAlertIcon } from "lucide-react";
import { LoadProblem } from "@/components/load-problem";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useGroup } from "@/components/use-group";
import { sheetUrl } from "@/lib/store";
import { tourTarget } from "@/lib/tour";

/** Everything the user should know about the Sheet before trusting the numbers below. */
export function SheetAlerts() {
  const { group, refresh, refreshError, balancesTabFailed } = useGroup();
  const { badRows } = group;
  const viewer = !group.canEdit;
  return (
    <>
      {viewer && (
        <Alert {...tourTarget("view-only")}>
          <EyeIcon />
          <AlertTitle>View only</AlertTitle>
          <AlertDescription>
            You can see everything in this group, but not change it. If you need to, ask whoever shared it with you.
          </AlertDescription>
        </Alert>
      )}
      <LoadProblem error={refreshError} title="This may be out of date" onRetry={() => void refresh()} />
      {badRows.length > 0 && (
        <Alert variant="destructive">
          <TriangleAlertIcon />
          <AlertTitle>
            {badRows.length === 1
              ? "1 row in the Sheet has a problem, so the balances may be wrong"
              : `${badRows.length} rows in the Sheet have problems, so the balances may be wrong`}
          </AlertTitle>
          <AlertDescription className="flex flex-col gap-2">
            <ul className="list-disc pl-4">
              {badRows.map((bad) => (
                <li key={`${bad.tab}-${bad.row}`}>
                  {bad.tab}, row {bad.row}: {bad.reason}.
                </li>
              ))}
            </ul>
            <span>
              Rows with problems are left out of the lists and the balances.{" "}
              {viewer ? (
                "Someone who can edit the group can fix them."
              ) : (
                <>
                  To undo a change made by hand, open{" "}
                  <a href={sheetUrl(group.id)} target="_blank" rel="noreferrer">
                    the Sheet
                  </a>{" "}
                  and use File &gt; Version history.
                </>
              )}
            </span>
          </AlertDescription>
        </Alert>
      )}
      {balancesTabFailed && (
        <Alert>
          <TriangleAlertIcon />
          <AlertTitle>Saved, but the Balances tab wasn&apos;t updated</AlertTitle>
          <AlertDescription>
            The balances here are right. The copy inside the Sheet will catch up with the next change.
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}
