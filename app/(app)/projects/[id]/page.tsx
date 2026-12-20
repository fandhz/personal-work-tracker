import { notFound } from "next/navigation";
import { requirePageUser } from "@/lib/session";
import {
  getProject,
  getTimelineData,
  listCategories,
  listMilestones,
  listNotes,
  listProjectAttachments,
  listTasks,
} from "@/lib/queries";
import { yearOf } from "@/lib/dates";
import { ProjectDetail } from "./project-detail";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;
  const p = await getProject(user, id);
  return { title: p ? p.name : "Project" };
}

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ year?: string; tab?: string }>;
}) {
  const user = await requirePageUser();
  const { id } = await params;
  const sp = await searchParams;
  const project = await getProject(user, id);
  if (!project) notFound();

  const sy = yearOf(project.startDate);
  const ey = yearOf(project.endDate);
  const req = Number(sp.year);
  const year =
    Number.isInteger(req) && req >= 2000 && req <= 2100
      ? req
      : user.timelineYear >= sy && user.timelineYear <= ey
        ? user.timelineYear
        : sy;

  const [tasks, milestones, notes, attachments, timeline, categories] = await Promise.all([
    listTasks(user, { projectId: id }, { includeArchived: true }),
    listMilestones(user, { projectId: id }),
    listNotes(user, { projectId: id }),
    listProjectAttachments(id),
    getTimelineData(user, year, { projectId: id }),
    listCategories(user.id),
  ]);

  return (
    <ProjectDetail
      project={project}
      tasks={tasks}
      milestones={milestones}
      notes={notes}
      attachments={attachments}
      timeline={timeline}
      categories={categories}
      year={year}
      yearRange={[sy, ey]}
      initialTab={sp.tab}
    />
  );
}
