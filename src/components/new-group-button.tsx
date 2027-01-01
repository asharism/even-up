"use client";

import { useRouter } from "next/navigation";
import { type ReactElement, type ReactNode } from "react";
import { NameDialog } from "@/components/name-dialog";
import { leaveDialogs } from "@/components/use-back";
import { createGroup } from "@/lib/store";

export function NewGroupButton({ trigger, children }: { trigger: ReactElement; children: ReactNode }) {
  const router = useRouter();
  return (
    <NameDialog
      title="New group"
      label="Group name"
      submitLabel="Create group"
      action={async (name) => {
        const id = await createGroup(name, window.location.origin);
        await leaveDialogs();
        router.push(`/group?id=${id}`);
      }}
      trigger={trigger}
    >
      {children}
    </NameDialog>
  );
}
