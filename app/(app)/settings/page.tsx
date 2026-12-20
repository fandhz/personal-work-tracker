import { requirePageUser } from "@/lib/session";
import { listCategories, listTags } from "@/lib/queries";
import { countSampleData } from "@/lib/sample-data";
import { prisma } from "@/lib/prisma";
import { SettingsView } from "@/components/settings/settings-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requirePageUser();
  const [categories, tags, sample] = await Promise.all([listCategories(user.id), listTags(user.id), countSampleData(prisma, user.id)]);
  return (
    <SettingsView
      settings={{
        id: user.id,
        name: user.name,
        email: user.email,
        timezone: user.timezone,
        timelineYear: user.timelineYear,
        weekStartsOn: user.weekStartsOn,
        weeklyCapacityHours: user.weeklyCapacityHours,
        maxActiveTasks: user.maxActiveTasks,
      }}
      categories={categories}
      tags={tags}
      sample={sample}
      maxUploadMb={Number(process.env.MAX_UPLOAD_MB ?? 25)}
    />
  );
}
