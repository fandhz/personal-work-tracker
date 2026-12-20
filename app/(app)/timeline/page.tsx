import { requirePageUser } from "@/lib/session";
import { getTimelineData, listCategories } from "@/lib/queries";
import { TimelineView } from "./timeline-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Master Timeline" };

export default async function TimelinePage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const y = Number(sp.year);
  const year = Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : user.timelineYear;
  const [{ projects, dependencies }, categories] = await Promise.all([getTimelineData(user, year), listCategories(user.id)]);
  const taskCount = projects.reduce((s, p) => s + p.tasks.reduce((a, t) => a + 1 + t.children.length, 0), 0);
  const msCount = projects.reduce((s, p) => s + p.milestones.length, 0);

  return (
    <div className="-mx-2 sm:mx-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2 px-2 sm:px-0">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Master Timeline {year}</h1>
          <p className="text-sm text-muted-foreground">
            {projects.length} projects · {taskCount} tasks & subtasks · {msCount} milestones — 1 January – 31 December {year}
          </p>
        </div>
      </div>
      <TimelineView projects={projects} dependencies={dependencies} year={year} categories={categories} />
    </div>
  );
}
