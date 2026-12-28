"use client";

import { HomeView } from "@/components/home-view";
import { LoadProblem } from "@/components/load-problem";
import { Loading } from "@/components/loading";
import { RequireSignIn } from "@/components/sign-in";
import { useRemote } from "@/components/use-remote";
import { listGroups } from "@/lib/store";

export default function HomePage() {
  return (
    <RequireSignIn>
      <Groups />
    </RequireSignIn>
  );
}

function Groups() {
  const { data, error, reload } = useRemote(listGroups);
  return (
    <>
      <LoadProblem error={error} title="Your groups couldn't be loaded" onRetry={() => void reload()} />
      {data ? <HomeView groups={data} /> : !error && <Loading>Loading your groups</Loading>}
    </>
  );
}
