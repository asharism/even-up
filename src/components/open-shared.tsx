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
import { Spinner } from "@/components/ui/spinner";
import { FormError } from "@/components/form-parts";
import { useSubmit } from "@/components/use-submit";
import { AppError } from "@/lib/errors";
import { changeAccount } from "@/lib/google/auth";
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
          You only do this once. Google opens a window with the group&apos;s file in it: tap the file, then
          Select. If Select is out of sight on a phone, turn it sideways or scroll across.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          disabled={pending}
          onClick={() =>
            submit(async () => {
              if (!(await pickFile(groupId))) throw new AppError(
                  "The file wasn't chosen. If the list was empty, the group isn't shared with this Google account: ask whoever sent the link to share it with you, or use another account.",
                );
              await onOpened();
            })
          }
        >
          {pending && <Spinner data-icon="inline-start" />}
          Choose the file
        </Button>
        <Button variant="ghost" onClick={changeAccount}>
          Use another account
        </Button>
        <FormError errors={errors} />
      </EmptyContent>
    </Empty>
  );
}
