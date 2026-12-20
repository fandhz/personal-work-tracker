import { requirePageUser } from "@/lib/session";
import { listMilestones } from "@/lib/queries";
import { MilestonesView } from "./milestones-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Milestones" };

export default async function MilestonesPage({ searchParams }: { searchParams: Promise<{ focus?: string }> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const milestones = await listMilestones(user);
  return <MilestonesView milestones={milestones} focusId={sp.focus} />;
}
