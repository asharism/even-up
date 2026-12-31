"use client";

import Link from "next/link";
import { AppFrame } from "@/components/app-frame";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

export default function NotFound() {
  return (
    <AppFrame showGroups={false}>
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>
            <h1>Nothing here</h1>
          </EmptyTitle>
          <EmptyDescription>This page doesn&apos;t exist, or its group was deleted.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link href="/" className={buttonVariants()}>
            Back to groups
          </Link>
        </EmptyContent>
      </Empty>
    </AppFrame>
  );
}