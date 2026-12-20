import { prisma } from "@/lib/prisma";
import { json, withAuth } from "@/lib/api";
import { toISODate } from "@/lib/dates";
import { stripHtml } from "@/lib/utils";

/** Global search across projects, tasks, subtasks, milestones and notes. */
export const GET = withAuth(async (req, { user }) => {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return json({ projects: [], tasks: [], milestones: [], notes: [] });
  const contains = { contains: q, mode: "insensitive" as const };

  const [projects, tasks, milestones, notes] = await Promise.all([
    prisma.project.findMany({
      where: { ownerId: user.id, OR: [{ name: contains }, { code: contains }, { description: contains }, { notes: contains }] },
      select: { id: true, name: true, code: true, status: true, archivedAt: true },
      take: 8,
    }),
    prisma.task.findMany({
      where: {
        project: { ownerId: user.id },
        OR: [{ name: contains }, { description: contains }, { notes: contains }, { checklist: { some: { text: contains } } }],
      },
      select: {
        id: true, name: true, status: true, dueDate: true, parentId: true,
        project: { select: { name: true } }, parent: { select: { name: true } },
      },
      orderBy: { dueDate: "asc" },
      take: 12,
    }),
    prisma.milestone.findMany({
      where: { project: { ownerId: user.id }, OR: [{ name: contains }, { description: contains }] },
      select: { id: true, name: true, targetDate: true, status: true, projectId: true, project: { select: { name: true } } },
      take: 6,
    }),
    prisma.note.findMany({
      where: { ownerId: user.id, OR: [{ title: contains }, { content: contains }] },
      select: { id: true, title: true, type: true, content: true, project: { select: { name: true } } },
      orderBy: { updatedAt: "desc" },
      take: 6,
    }),
  ]);

  return json({
    projects: projects.map((p) => ({ ...p, archived: !!p.archivedAt, archivedAt: undefined })),
    tasks: tasks.map((t) => ({
      id: t.id,
      name: t.name,
      status: t.status,
      dueDate: toISODate(t.dueDate),
      isSubtask: !!t.parentId,
      parentName: t.parent?.name ?? null,
      projectName: t.project.name,
    })),
    milestones: milestones.map((m) => ({
      id: m.id,
      name: m.name,
      status: m.status,
      targetDate: toISODate(m.targetDate),
      projectId: m.projectId,
      projectName: m.project.name,
    })),
    notes: notes.map((n) => {
      const text = stripHtml(n.content);
      const idx = text.toLowerCase().indexOf(q.toLowerCase());
      const snippet = idx >= 0 ? text.slice(Math.max(0, idx - 40), idx + 80) : text.slice(0, 100);
      return { id: n.id, title: n.title, type: n.type, projectName: n.project?.name ?? null, snippet };
    }),
  });
});
