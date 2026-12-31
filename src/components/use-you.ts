"use client";

import { useSyncExternalStore } from "react";
import { useGroup } from "@/components/use-group";
import { onRemember, recall, remember } from "@/lib/device";
import { type People, SKIPPED, whoIsYou, youKey } from "@/lib/you";

/** Which person in the open group is using the app, as remembered for this account on this device. */
export function useYou() {
  const { group, account } = useGroup();
  const key = account && youKey(account, group.id);
  const answer = useSyncExternalStore(onRemember, () => key && recall(key), () => null);
  const { you, ask } = whoIsYou(answer, group, group.canEdit);
  const people: People = { names: new Map(group.members.map((m) => [m.id, m.name])), you };
  const answerWith = (value: string) => {
    if (key) remember(key, value);
  };
  return {
    you,
    // Without an account there is nowhere to keep the answer, so don't ask.
    ask: ask && key !== null,
    people,
    choose: answerWith,
    skip: () => answerWith(SKIPPED),
  };
}
