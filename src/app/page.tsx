"use client";

import { HomeView } from "@/components/home-view";
import { LoadProblem } from "@/components/load-problem";
import { Loading } from "@/components/loading";
import { RequireSignIn, SetupAlert } from "@/components/sign-in";
import { AppFrame } from "@/components/app-frame";
import { useGroups, useReloadGroupsOnHome } from "@/components/use-groups";

export default function HomePage() {
  return (
    <RequireSignIn>
      <Groups />
    </RequireSignIn>
  );
}

function Groups() {
  const { data, error, reload } = useGroups();
  useReloadGroupsOnHome();
  return (
    <AppFrame showGroups={false}>
      <SetupAlert />
      <LoadProblem error={error} title="Your groups couldn't be loaded" onRetry={() => void reload()} />
      {data ? <HomeView groups={data} /> : !error && <Loading>Loading your groups</Loading>}
    </AppFrame>
  );
}