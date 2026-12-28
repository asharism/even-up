import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GroupView } from "@/components/group-view";
import { getDb } from "@/lib/db";
import { getGroup } from "@/lib/store";

export const dynamic = "force-dynamic"; // always read the data file, never prerender

export async function generateMetadata({ params }: PageProps<"/groups/[id]">): Promise<Metadata> {
  return { title: getGroup(getDb(), Number((await params).id))?.name };
}

export default async function GroupPage({ params }: PageProps<"/groups/[id]">) {
  const group = getGroup(getDb(), Number((await params).id));
  if (!group) notFound();
  return <GroupView group={group} />;
}
