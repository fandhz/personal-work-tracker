/**
 * Task/project business operations shared by API routes.
 */
import { Prisma } from "@prisma/client";
import { addDays, diffDays, toISODate } from "./dates";
import { canContinue, nextOccurrenceStart } from "./recurrence";
import { projectCodeFromName } from "./utils";
import { prisma } from "./prisma";
import { HttpError } from "./api";

type Tx = Prisma.TransactionClient;
const asDate = (s: string) => new Date(`${s}T00:00:00.000Z`);

/** When a recurring task is completed, create the next occurrence and move the rule to it. */
export async function spawnNextOccurrence(tx: Tx, taskId: string): Promise<string | null> {
  const task = await tx.task.findUnique({
    where: { id: taskId },
    include: { recurrence: true, tags: { select: { id: true } }, checklist: { orderBy: { sortOrder: "asc" } } },
  });
  if (!task?.recurrence) return null;
  const rule = task.recurrence;
  const start = toISODate(task.startDate);
  const due = toISODate(task.dueDate);
  const ruleDto = {
    frequency: rule.frequency,
    interval: rule.interval,
    daysOfWeek: rule.daysOfWeek,
    endDate: rule.endDate ? toISODate(rule.endDate) : null,
    count: rule.count,
    occurrenceIndex: rule.occurrenceIndex,
    anchorDay: rule.anchorDay,
  };
  const nextStart = nextOccurrenceStart(start, ruleDto);
  const nextIndex = rule.occurrenceIndex + 1;
  if (!canContinue(nextStart, ruleDto, nextIndex)) return null;
  const nextDue = addDays(nextStart, diffDays(start, due));
  const next = await tx.task.create({
    data: {
      projectId: task.projectId,
      parentId: task.parentId,
      name: task.name,
      description: task.description,
      startDate: asDate(nextStart),
      dueDate: asDate(nextDue),
      priority: task.priority,
      status: "NOT_STARTED",
      progress: 0,
      estimatedHours: task.estimatedHours,
      notes: task.notes,
      reminderDaysBefore: task.reminderDaysBefore,
      isSample: task.isSample,
      sortOrder: task.sortOrder,
      tags: { connect: task.tags },
      checklist: { create: task.checklist.map((c, i) => ({ text: c.text, done: false, sortOrder: i })) },
    },
  });
  await tx.recurrenceRule.update({ where: { id: rule.id }, data: { taskId: next.id, occurrenceIndex: nextIndex } });
  return next.id;
}

/** Deep-copies a task (with subtasks, checklist reset, tags, recurrence). Returns old→new id map. */
export async function duplicateTaskTree(
  tx: Tx,
  taskId: string,
  opts: { projectId?: string; parentId?: string | null; rename?: boolean; shiftDays?: number } = {},
  idMap: Map<string, string> = new Map(),
): Promise<Map<string, string>> {
  const t = await tx.task.findUnique({
    where: { id: taskId },
    include: {
      tags: { select: { id: true } },
      checklist: { orderBy: { sortOrder: "asc" } },
      recurrence: true,
      subtasks: { select: { id: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
    },
  });
  if (!t) return idMap;
  const shift = opts.shiftDays ?? 0;
  const copy = await tx.task.create({
    data: {
      projectId: opts.projectId ?? t.projectId,
      parentId: opts.parentId === undefined ? t.parentId : opts.parentId,
      name: opts.rename ? `${t.name} (Copy)` : t.name,
      description: t.description,
      startDate: asDate(addDays(toISODate(t.startDate), shift)),
      dueDate: asDate(addDays(toISODate(t.dueDate), shift)),
      priority: t.priority,
      status: "NOT_STARTED",
      progress: 0,
      estimatedHours: t.estimatedHours,
      notes: t.notes,
      reminderDaysBefore: t.reminderDaysBefore,
      sortOrder: t.sortOrder + (opts.rename ? 1 : 0),
      tags: { connect: t.tags },
      checklist: { create: t.checklist.map((c, i) => ({ text: c.text, done: false, sortOrder: i })) },
      recurrence: t.recurrence
        ? {
            create: {
              frequency: t.recurrence.frequency,
              interval: t.recurrence.interval,
              daysOfWeek: t.recurrence.daysOfWeek,
              endDate: t.recurrence.endDate,
              count: t.recurrence.count,
              anchorDay: t.recurrence.anchorDay,
            },
          }
        : undefined,
    },
  });
  idMap.set(t.id, copy.id);
  for (const s of t.subtasks) {
    await duplicateTaskTree(tx, s.id, { projectId: opts.projectId ?? t.projectId, parentId: copy.id, shiftDays: shift }, idMap);
  }
  return idMap;
}

/** Copies dependencies whose both ends were duplicated. */
export async function copyDependencies(tx: Tx, idMap: Map<string, string>) {
  const ids = [...idMap.keys()];
  if (!ids.length) return;
  const deps = await tx.taskDependency.findMany({ where: { predecessorId: { in: ids }, successorId: { in: ids } } });
  for (const d of deps) {
    await tx.taskDependency.create({
      data: { predecessorId: idMap.get(d.predecessorId)!, successorId: idMap.get(d.successorId)!, type: d.type },
    });
  }
}

export async function shiftTaskTree(tx: Tx, taskId: string, days: number) {
  if (!days) return;
  await tx.$executeRaw`UPDATE "Task" SET "startDate" = "startDate" + ${days}::int, "dueDate" = "dueDate" + ${days}::int, "updatedAt" = now() WHERE "id" = ${taskId} OR "parentId" = ${taskId}`;
}

export async function shiftProject(tx: Tx, projectId: string, days: number) {
  if (!days) return;
  await tx.$executeRaw`UPDATE "Project" SET "startDate" = "startDate" + ${days}::int, "endDate" = "endDate" + ${days}::int, "updatedAt" = now() WHERE "id" = ${projectId}`;
  await tx.$executeRaw`UPDATE "Task" SET "startDate" = "startDate" + ${days}::int, "dueDate" = "dueDate" + ${days}::int, "updatedAt" = now() WHERE "projectId" = ${projectId}`;
  await tx.$executeRaw`UPDATE "Milestone" SET "targetDate" = "targetDate" + ${days}::int, "updatedAt" = now() WHERE "projectId" = ${projectId}`;
}

export async function uniqueProjectCode(tx: Tx, ownerId: string, base: string): Promise<string> {
  const clean = (base || "PRJ").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24) || "PRJ";
  const existing = await tx.project.findMany({
    where: { ownerId, code: { startsWith: clean } },
    select: { code: true },
  });
  const taken = new Set(existing.map((e) => e.code));
  if (!taken.has(clean)) return clean;
  for (let i = 2; i < 10000; i++) {
    const c = `${clean}-${i}`;
    if (!taken.has(c)) return c;
  }
  return `${clean}-${Date.now()}`;
}

export function autoCode(name: string) {
  return projectCodeFromName(name);
}

/** Resolves and validates the project/task a note is attached to. */
export async function resolveNoteLinks(userId: string, projectId?: string | null, taskId?: string | null) {
  let pId = projectId ?? null;
  const tId = taskId ?? null;
  if (tId) {
    const t = await prisma.task.findFirst({ where: { id: tId, project: { ownerId: userId } }, select: { projectId: true } });
    if (!t) throw new HttpError(400, "Unknown task");
    pId = t.projectId;
  } else if (pId) {
    const p = await prisma.project.findFirst({ where: { id: pId, ownerId: userId }, select: { id: true } });
    if (!p) throw new HttpError(400, "Unknown project");
  }
  return { projectId: pId, taskId: tId };
}

/** True if adding predecessor → successor would create a cycle. */
export async function wouldCreateCycle(tx: Tx, predecessorId: string, successorId: string) {
  if (predecessorId === successorId) return true;
  const seen = new Set<string>();
  let frontier = [successorId];
  while (frontier.length) {
    const edges = await tx.taskDependency.findMany({
      where: { predecessorId: { in: frontier } },
      select: { successorId: true },
    });
    const next: string[] = [];
    for (const e of edges) {
      if (e.successorId === predecessorId) return true;
      if (!seen.has(e.successorId)) {
        seen.add(e.successorId);
        next.push(e.successorId);
      }
    }
    frontier = next;
  }
  return false;
}
