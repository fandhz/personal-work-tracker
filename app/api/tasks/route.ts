import { prisma } from "@/lib/prisma";
import { HttpError, json, notFound, readJson, withAuth } from "@/lib/api";
import { taskCreateSchema } from "@/lib/validation";
import { listTasks, taskInclude, toTaskDTO } from "@/lib/queries";
import { recalcProject, recalcTaskTree } from "@/lib/progress";
import type { Prisma } from "@prisma/client";

const asDate = (s: string) => new Date(`${s}T00:00:00.000Z`);

export const GET = withAuth(async (req, { user }) => {
  const url = new URL(req.url);
  const where: Prisma.TaskWhereInput = {};
  const projectId = url.searchParams.get("projectId");
  const q = url.searchParams.get("q");
  const topLevel = url.searchParams.get("topLevel");
  if (projectId) where.projectId = projectId;
  if (topLevel === "true") where.parentId = null;
  if (q) where.name = { contains: q, mode: "insensitive" };
  return json(await listTasks(user, where));
});

export const POST = withAuth(async (req, { user }) => {
  const body = taskCreateSchema.parse(await readJson(req));
  const project = await prisma.project.findFirst({ where: { id: body.projectId, ownerId: user.id }, select: { id: true } });
  if (!project) throw notFound("Project");
  if (body.parentId) {
    const parent = await prisma.task.findFirst({ where: { id: body.parentId, projectId: project.id }, select: { parentId: true } });
    if (!parent) throw new HttpError(400, "Parent task not found in this project");
    if (parent.parentId) throw new HttpError(400, "Subtasks cannot contain further subtasks — use the checklist instead");
  }
  const tagIds = body.tagIds?.length
    ? (await prisma.tag.findMany({ where: { id: { in: body.tagIds }, ownerId: user.id }, select: { id: true } })).map((t) => t.id)
    : [];
  const completed = body.status === "COMPLETED";

  const created = await prisma.$transaction(async (tx) => {
    const siblings = await tx.task.count({ where: { projectId: project.id, parentId: body.parentId ?? null } });
    const task = await tx.task.create({
      data: {
        projectId: project.id,
        parentId: body.parentId ?? null,
        name: body.name,
        description: body.description ?? null,
        startDate: asDate(body.startDate),
        dueDate: asDate(body.dueDate),
        priority: body.priority,
        status: body.status,
        progress: completed ? 100 : body.progress,
        estimatedHours: body.estimatedHours ?? null,
        actualHours: body.actualHours ?? null,
        notes: body.notes ?? null,
        reminderDaysBefore: body.reminderDaysBefore ?? null,
        completedAt: completed ? new Date() : null,
        sortOrder: siblings,
        tags: tagIds.length ? { connect: tagIds.map((id) => ({ id })) } : undefined,
      },
    });
    if (task.parentId) await recalcTaskTree(tx, task.parentId);
    else await recalcProject(tx, project.id);
    return tx.task.findUniqueOrThrow({ where: { id: task.id }, include: taskInclude });
  });
  return json(toTaskDTO(created), 201);
});
