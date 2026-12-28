"use client";

import { FolderOpenIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { FormError } from "@/components/form-parts";
import { useSubmit } from "@/components/use-submit";
import { AppError } from "@/lib/errors";
import { signOut } from "@/lib/google/auth";
import { pickFile } from "@/lib/google/picker";

/** Where an invite link lands the first time: Google needs the user to choose the file once. */
export function OpenShared({ groupId, onOpened }: { groupId: string; onOpened: () => Promise<unknown> }) {
  const { errors, pending, submit } = useSubmit();
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FolderOpenIcon />
        </EmptyMedia>
        <EmptyTitle>
          <h1>Open a shared group</h1>
        </EmptyTitle>
        <EmptyDescription>
          The first time, Google asks you to choose the group&apos;s file so that Even Up may open it. If
          the list is empty, the file isn&apos;t shared with this Google account, or it was deleted. Ask
          whoever sent the link, or use another account.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          disabled={pending}
          onClick={() =>
            submit(async () => {
              if (!(await pickFile(groupId))) throw new AppError("The group's file wasn't chosen.");
              await onOpened();
            })
          }
        >
          Choose the file
        </Button>
        <Button variant="ghost" onClick={signOut}>
          Use another account
        </Button>
        <FormError errors={errors} />
      </EmptyContent>
    </Empty>
  );
}
