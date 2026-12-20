import { prisma } from "@/lib/prisma";
import { HttpError, json, notFound, readJson, withAuth } from "@/lib/api";
import { taskUpdateSchema } from "@/lib/validation";
import { getTaskDetail, ownedTask, taskInclude, toTaskDTO } from "@/lib/queries";
import { recalcProject, recalcTaskTree, syncLeafStatus } from "@/lib/progress";
import { spawnNextOccurrence } from "@/lib/task-service";
import { deleteUploads } from "@/lib/storage";
import { toISODate } from "@/lib/dates";
import type { Prisma } from "@prisma/client";

const asDate = (s: string) => new Date(`${s}T00:00:00.000Z`);

export const GET = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const task = await getTaskDetail(user, params.id);
  if (!task) throw notFound("Task");
  return json(task);
});

export const PATCH = withAuth<{ id: string }>(async (req, { user, params }) => {
  const body = taskUpdateSchema.parse(await readJson(req));
  const current = await prisma.task.findFirst({
    where: { id: params.id, ...ownedTask(user.id) },
    include: { _count: { select: { subtasks: true, checklist: true } }, recurrence: { select: { id: true } } },
  });
  if (!current) throw notFound("Task");

  const start = body.startDate ?? toISODate(current.startDate);
  const due = body.dueDate ?? toISODate(current.dueDate);
  if (due < start) throw new HttpError(400, "Due date must be on or after start date");

  let newProjectId: string | null = null;
  if (body.projectId && body.projectId !== current.projectId) {
    if (current.parentId) throw new HttpError(400, "Move the parent task to change the project of a subtask");
    const p = await prisma.project.findFirst({ where: { id: body.projectId, ownerId: user.id }, select: { id: true } });
    if (!p) throw new HttpError(400, "Unknown project");
    newProjectId = p.id;
  }

  const derived = current._count.subtasks > 0 || current._count.checklist > 0;
  const data: Prisma.TaskUpdateInput = {
    name: body.name,
    description: body.description,
    startDate: body.startDate ? asDate(body.startDate) : undefined,
    dueDate: body.dueDate ? asDate(body.dueDate) : undefined,
    priority: body.priority,
    estimatedHours: body.estimatedHours,
    actualHours: body.actualHours,
    notes: body.notes,
    reminderDaysBefore: body.reminderDaysBefore,
  };
  if (newProjectId) data.project = { connect: { id: newProjectId } };

  const completing = body.status === "COMPLETED" && current.status !== "COMPLETED";
  if (derived) {
    // progress is computed; status changes are honoured
    if (body.status !== undefined) {
      data.status = body.status;
      data.completedAt = body.status === "COMPLETED" ? (current.completedAt ?? new Date()) : null;
      // e.g. all subtasks cancelled: nothing to compute from, so completion means 100%.
      if (body.status === "COMPLETED") data.progress = 100;
    }
  } else {
    Object.assign(
      data,
      syncLeafStatus({ status: body.status, progress: body.progress }, {
        status: current.status,
        progress: current.progress,
        completedAt: current.completedAt,
      }),
    );
  }

  if (body.tagIds) {
    const tags = await prisma.tag.findMany({ where: { id: { in: body.tagIds }, ownerId: user.id }, select: { id: true } });
    data.tags = { set: tags.map((t) => ({ id: t.id })) };
  }

  const result = await prisma.$transaction(
    async (tx) => {
      await tx.task.update({ where: { id: current.id }, data });
      if (newProjectId) {
        await tx.task.updateMany({ where: { parentId: current.id }, data: { projectId: newProjectId } });
      }
      if (derived && completing) {
        // completing a parent completes all of its children
        await tx.task.updateMany({
          where: { parentId: current.id, status: { notIn: ["COMPLETED", "CANCELLED"] } },
          data: { status: "COMPLETED", progress: 100, completedAt: new Date() },
        });
        await tx.checklistItem.updateMany({ where: { taskId: current.id }, data: { done: true } });
      }
      // An explicit non-completed status (reopen / hold / waiting) must survive the roll-up.
      const keepStatus = derived && body.status !== undefined && body.status !== "COMPLETED";
      await recalcTaskTree(tx, current.id, { keepStatus });
      if (newProjectId) await recalcProject(tx, current.projectId);
      let nextId: string | null = null;
      if (completing && current.recurrence) nextId = await spawnNextOccurrence(tx, current.id);
      if (nextId) await recalcTaskTree(tx, nextId);
      const task = await tx.task.findUniqueOrThrow({ where: { id: current.id }, include: taskInclude });
      return { task, nextId };
    },
    { timeout: 20_000 },
  );
  return json({ ...toTaskDTO(result.task), nextOccurrenceId: result.nextId });
});

export const DELETE = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const task = await prisma.task.findFirst({
    where: { id: params.id, ...ownedTask(user.id) },
    select: { id: true, parentId: true, projectId: true },
  });
  if (!task) throw notFound("Task");
  const files = await prisma.attachment.findMany({
    where: { kind: "FILE", OR: [{ taskId: task.id }, { task: { parentId: task.id } }] },
    select: { storagePath: true },
  });
  await prisma.$transaction(async (tx) => {
    await tx.task.delete({ where: { id: task.id } });
    if (task.parentId) await recalcTaskTree(tx, task.parentId);
    else await recalcProject(tx, task.projectId);
  });
  await deleteUploads(files.map((f) => f.storagePath));
  return json({ ok: true });
});
