"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppFrame } from "@/components/app-frame";
import { AskYou } from "@/components/ask-you";
import { BalancesSection, PaymentsSection } from "@/components/balances-section";
import { ExpenseList } from "@/components/expense-list";
import { GroupNav } from "@/components/group-nav";
import { PeoplePanel, SharePanel } from "@/components/group-panel";
import { CompactGroupHeader, GroupTitleBlock } from "@/components/group-top";
import { peopleDescription, PeopleBody } from "@/components/members-card";
import { RecapPanel } from "@/components/recap";
import { SectionHeading } from "@/components/section-heading";
import { SetupAlert } from "@/components/sign-in";
import { SheetAlerts } from "@/components/sheet-alerts";
import { TourOffer, useTourPlace } from "@/components/tour";
import { useGroup } from "@/components/use-group";
import { useGroups } from "@/components/use-groups";
import { useKeepPlace } from "@/components/use-keep-place";
import { useYou } from "@/components/use-you";
import { netBalances } from "@/lib/balances";

type Panel = "people" | "share" | "recap";

export function GroupView() {
  const { group } = useGroup();
  const { id: groupId, canEdit, members, expenses, payments, name: groupName } = group;
  const params = useSearchParams();
  const panelParam = params.get("panel");
  const isNew = expenses.length + payments.length + group.badRows.length === 0;
  const panel: Panel | null =
    panelParam === "share"
      ? "share"
      : (panelParam === "people" || panelParam === "recap") && !isNew
        ? panelParam
        : null;
  const { reload: reloadGroups, data: groupsList } = useGroups();
  const sentinelRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const pushedPanel = useRef(false);
  const [inExpenses, setInExpenses] = useState(false);

  const ids = members.map((m) => m.id);
  const { ask } = useYou();
  const nets = netBalances(ids, expenses, payments);
  useTourPlace({ page: "group", canEdit, empty: isNew });
  useKeepPlace(groupId);

  const loaded = groupsList !== null;
  useEffect(() => {
    if (!loaded) return;
    const found = groupsList.some((g) => g.id === group.id && g.name === group.name);
    if (!found) void reloadGroups();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload at most once per id/name change; groupsList in deps would loop if Drive keeps returning a stale name
  }, [group.id, group.name, loaded, reloadGroups]);

  useEffect(() => {
    if (panel === null) pushedPanel.current = false;
  }, [panel]);

  useEffect(() => {
    const el = document.getElementById("expense-section");
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setInExpenses(entry.isIntersecting), {
      rootMargin: "-50% 0px -50% 0px",
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [members.length, expenses.length]);

  const openPanel = useCallback(
    (next: Panel, opener: HTMLElement) => {
      if (next !== "share" && isNew) return;
      openerRef.current = opener;
      const url = new URL(window.location.href);
      url.searchParams.set("panel", next);
      window.history.pushState(null, "", url);
      pushedPanel.current = true;
    },
    [isNew],
  );

  const closePanel = useCallback(() => {
    if (pushedPanel.current) {
      pushedPanel.current = false; // going back takes a moment, and must not happen twice
      window.history.back();
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.delete("panel");
    window.history.replaceState(null, "", url);
  }, []);

  const panelFinalFocus = useCallback(() => {
    const opener = openerRef.current;
    if (opener && opener.offsetParent !== null) return opener;
    return document.getElementById("group-name") ?? undefined;
  }, []);

  const onPanelOpenChange = (open: boolean) => {
    if (!open) closePanel();
  };

  const groupNav = (
    <GroupNav variant="slim" isNew={isNew} inExpenses={inExpenses} onOpenPanel={openPanel} />
  );
  const groupNavLg = (
    <GroupNav variant="rail" isNew={isNew} inExpenses={inExpenses} onOpenPanel={openPanel} />
  );

  return (
    <AppFrame
      groupId={groupId}
      groupName={groupName}
      groupCanEdit={canEdit}
      back
      groupNav={
        <>
          <div className="lg:hidden">{groupNav}</div>
          <div className="hidden lg:contents">{groupNavLg}</div>
        </>
      }
      bar={<GroupNav variant="bar" isNew={isNew} inExpenses={inExpenses} onOpenPanel={openPanel} />}
    >
      <CompactGroupHeader sentinelRef={sentinelRef} nets={nets} isNew={isNew} inExpenses={inExpenses} onOpenPanel={openPanel} />
      <GroupTitleBlock sentinelRef={sentinelRef} nets={nets} isNew={isNew} onOpenPanel={openPanel} />
      <SheetAlerts />
      <SetupAlert />
      <TourOffer page="group" />
      {isNew && (
        <section>
          <SectionHeading title="People" />
          <p className="pt-3 text-sm text-muted-foreground">{peopleDescription(members.length, canEdit)}</p>
          <div className="pt-2">
            <PeopleBody />
          </div>
        </section>
      )}
      {ask && <AskYou />}
      {members.length > 0 && !isNew && (
        <div className="grid items-start gap-x-10 gap-y-8 md:grid-cols-2 xl:grid-cols-3">
          <BalancesSection nets={nets} />
          <div className="md:col-span-2 xl:col-span-1">
            <PaymentsSection />
          </div>
        </div>
      )}
      <ExpenseList isNew={isNew} />
      <PeoplePanel open={panel === "people"} onOpenChange={onPanelOpenChange} finalFocus={panelFinalFocus} />
      <RecapPanel open={panel === "recap"} onOpenChange={onPanelOpenChange} finalFocus={panelFinalFocus} />
      <SharePanel open={panel === "share"} onOpenChange={onPanelOpenChange} finalFocus={panelFinalFocus} />
    </AppFrame>
  );
}
