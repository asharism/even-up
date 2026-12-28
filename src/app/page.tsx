import { HomeView } from "@/components/home-view";
import { getDb } from "@/lib/db";
import { listGroups } from "@/lib/store";

export const dynamic = "force-dynamic"; // always read the data file, never prerender

export default function HomePage() {
  return <HomeView groups={listGroups(getDb())} />;
}
