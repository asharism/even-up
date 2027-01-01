"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import NotFound from "@/app/not-found";
import { AppFrame } from "@/components/app-frame";
import { GroupView } from "@/components/group-view";
import { LoadProblem } from "@/components/load-problem";
import { Loading } from "@/components/loading";
import { notify } from "@/components/notice";
import { OpenShared } from "@/components/open-shared";
import { RequireSignIn, SetupAlert } from "@/components/sign-in";
import { GroupContext } from "@/components/use-group";
import { useRemote } from "@/components/use-remote";
import { changeGroup } from "@/lib/change";
import { GoogleError } from "@/lib/errors";
import { getAccountId } from "@/lib/google/api";
import { auth } from "@/lib/google/auth";
import { isGroupId, loadGroup, writeBalancesTab } from "@/lib/store";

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
  if (!id || !isGroupId(id)) return <NotFound />;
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
    if (!group) return;
    document.title = `${group.name} · Even Up`;
    return () => {
      document.title = "Even Up"; // the name must not outlast the page, for example after signing out
    };
  }, [group]);

  // Access can also be taken away later, so this comes before showing an older copy.
  if (error instanceof GoogleError && error.kind === "no-access") {
    return (
      <AppFrame back groupId={id}>
        <SetupAlert />
        <OpenShared groupId={id} onOpened={reload} />
      </AppFrame>
    );
  }
  if (!data || !group) {
    return (
      <AppFrame back groupId={id}>
        <LoadProblem error={error} title="This group couldn't be loaded" onRetry={() => void reload()} />
        {!error && <Loading>Loading group</Loading>}
      </AppFrame>
    );
  }

  const change = async (save: () => Promise<void>) => {
    const session = auth.getSession();
    const fresh = await changeGroup(
      group,
      save,
      async () => (await reload())?.group ?? null,
      (now) => {
        // The form this came from closes, so its message has to go somewhere else.
        notify(`${now === "view" ? "You can only view this group now." : "Google refused the change."} Nothing was saved.`, false);
        requestAnimationFrame(() => document.getElementById("group-name")?.focus());
      },
    );
    if (!fresh?.canEdit) return; // saved, and `error` says why it couldn't be shown
    if (auth.getSession() !== session) return; // someone else may be signed in, who shouldn't write for this person
    writeBalancesTab(fresh).then(
      () => setBalancesTabFailed(false),
      () => setBalancesTabFailed(true),
    );
  };

  return (
    <GroupContext value={{ group, account: data.account, change, refresh: reload, refreshing: loading, refreshError: error, balancesTabFailed }}>
      <GroupView />
    </GroupContext>
  );
}