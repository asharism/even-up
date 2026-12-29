"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import NotFound from "@/app/not-found";
import { GroupView } from "@/components/group-view";
import { LoadProblem } from "@/components/load-problem";
import { Loading } from "@/components/loading";
import { OpenShared } from "@/components/open-shared";
import { RequireSignIn } from "@/components/sign-in";
import { GroupContext } from "@/components/use-group";
import { useRemote } from "@/components/use-remote";
import { GoogleError } from "@/lib/errors";
import { getAccountId } from "@/lib/google/api";
import { loadGroup, writeBalancesTab } from "@/lib/store";

/** A group lives at /group?id=<spreadsheet ID>, which is also its invite link. */
export default function GroupPage() {
  return (
    <Suspense>
      <GroupFromUrl />
    </Suspense>
  );
}

function GroupFromUrl() {
  const id = useSearchParams().get("id");
  if (!id) return <NotFound />;
  return (
    <RequireSignIn forGroup>
      <GroupLoader key={id} id={id} />
    </RequireSignIn>
  );
}

function GroupLoader({ id }: { id: string }) {
  const { data, error, loading, reload } = useRemote(
    useCallback(
      () => Promise.all([loadGroup(id), getAccountId().catch(() => null)]).then(([group, account]) => ({ group, account })),
      [id],
    ),
  );
  const group = data?.group;
  const [balancesTabFailed, setBalancesTabFailed] = useState(false);

  useEffect(() => {
    if (group) document.title = `${group.name} · Even Up`;
  }, [group]);

  // Access can also be taken away later, so this comes before showing an older copy.
  if (error instanceof GoogleError && error.kind === "no-access") {
    return <OpenShared groupId={id} onOpened={reload} />;
  }
  if (!data || !group) {
    return (
      <>
        <LoadProblem error={error} title="This group couldn't be loaded" onRetry={() => void reload()} />
        {!error && <Loading>Loading group</Loading>}
      </>
    );
  }

  async function change(save: () => Promise<void>) {
    await save();
    const fresh = await reload();
    if (!fresh) return; // saved, and `error` says why it couldn't be shown
    writeBalancesTab(fresh.group).then(
      () => setBalancesTabFailed(false),
      () => setBalancesTabFailed(true),
    );
  }

  return (
    <GroupContext value={{ group, account: data.account, change, refresh: reload, refreshing: loading, refreshError: error, balancesTabFailed }}>
      <GroupView />
    </GroupContext>
  );
}
