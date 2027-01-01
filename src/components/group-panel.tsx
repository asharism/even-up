"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SIDE_VISIBLE_AREA, VisibleArea } from "@/components/form-dialog";
import { PeopleBody, peopleDescription } from "@/components/members-card";
import { ShareBody } from "@/components/share-card";
import { useGroup } from "@/components/use-group";

/**
 * Once opened, a panel stays in the page while closed. So what was typed or chosen is still there next
 * time, and saving can finish.
 */
function useOnceTrue(value: boolean) {
  const [was, setWas] = useState(value);
  if (value && !was) setWas(true);
  return was;
}

export function PeoplePanel({
  open,
  onOpenChange,
  finalFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus: () => HTMLElement | undefined;
}) {
  const { group } = useGroup();
  const opened = useOnceTrue(open);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent side keepMounted={opened} finalFocus={finalFocus} className={SIDE_VISIBLE_AREA}>
        {open && <VisibleArea />}
        <DialogHeader className="shrink-0 p-5 pr-12">
          <DialogTitle>People</DialogTitle>
          <DialogDescription>{peopleDescription(group.members.length, group.canEdit)}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">
          <PeopleBody />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function SharePanel({
  open,
  onOpenChange,
  finalFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus: () => HTMLElement | undefined;
}) {
  const { group } = useGroup();
  const opened = useOnceTrue(open);
  const viewer = !group.canEdit;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent side keepMounted={opened} finalFocus={finalFocus} className={SIDE_VISIBLE_AREA}>
        {open && <VisibleArea />}
        <DialogHeader className="shrink-0 p-5 pr-12">
          <DialogTitle>{viewer ? "The group's Sheet" : "Share this group"}</DialogTitle>
          <DialogDescription>
            {viewer
              ? "This group is kept in a Google Sheet, which you can look at too."
              : group.canShare
                ? "Invite people by email. Who can open it is listed under Who has access."
                : "Google doesn't let your account invite people to this group. Ask whoever created it. The link works for people who already have access."}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">
          <ShareBody />
        </div>
      </DialogContent>
    </Dialog>
  );
}
