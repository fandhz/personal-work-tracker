/**
 * Automatic progress calculation.
 *
 *  - Leaf task: progress is manual; status COMPLETED ⇒ 100%.
 *  - Task with checklist (no subtasks): progress = checked / total.
 *  - Task with subtasks: weighted average of subtask progress (weight = estimated hours, default 1).
 *  - Project (autoProgress = true): weighted average of its top-level tasks.
 * Cancelled items are excluded from averages.
 */
import { Prisma, PrismaClient, type TaskStatus } from "@prisma/client";
import { spawnNextOccurrence } from "./task-service";

type Db = Prisma.TransactionClient | PrismaClient;

function weightedAverage(items: { progress: number; estimatedHours: number | null }[]) {
  let sum = 0;
  let weight = 0;
  for (const i of items) {
    const w = i.estimatedHours && i.estimatedHours > 0 ? i.estimatedHours : 1;
    sum += i.progress * w;
    weight += w;
  }
  return weight > 0 ? Math.round(sum / weight) : 0;
}

/** Keep status/progress/completedAt consistent for a manual (leaf) update. */
export function syncLeafStatus(
  patch: { status?: TaskStatus; progress?: number },
  current: { status: TaskStatus; progress: number; completedAt: Date | null },
): { status?: TaskStatus; progress?: number; completedAt?: Date | null } {
  const out: { status?: TaskStatus; progress?: number; completedAt?: Date | null } = { ...patch };
  if (patch.status !== undefined) {
    if (patch.status === "COMPLETED") {
      out.progress = 100;
      out.completedAt = current.completedAt ?? new Date();
    } else {
      out.completedAt = null;
      if (patch.progress === undefined) {
        if (patch.status === "NOT_STARTED") out.progress = 0;
        else if (current.status === "COMPLETED" && current.progress === 100) out.progress = 90;
      }
    }
  } else if (patch.progress !== undefined) {
    if (patch.progress === 100 && current.status !== "COMPLETED") {
      out.status = "COMPLETED";
      out.completedAt = new Date();
    } else if (patch.progress < 100 && current.status === "COMPLETED") {
      out.status = "IN_PROGRESS";
      out.completedAt = null;
    } else if (patch.progress > 0 && current.status === "NOT_STARTED") {
      out.status = "IN_PROGRESS";
    }
  }
  return out;
}

export async function recalcProject(db: Db, projectId: string) {
  const project = await db.project.findUnique({ where: { id: projectId }, select: { autoProgress: true } });
  if (!project?.autoProgress) return;
  const tasks = await db.task.findMany({
    where: { projectId, parentId: null, status: { not: "CANCELLED" } },
    select: { progress: true, estimatedHours: true },
  });
  // No counted tasks left (all deleted or cancelled) ⇒ 0, never a stale value.
  await db.project.update({ where: { id: projectId }, data: { progress: tasks.length ? weightedAverage(tasks) : 0 } });
}

export interface RecalcOptions {
  /**
   * The task's status was just set explicitly by the user (e.g. reopening a task whose
   * children are all done): update its progress but do not auto-change its status.
   */
  keepStatus?: boolean;
}

/**
 * Recalculate a task (if derived) and propagate up to its parent and project.
 * When a recurring task becomes COMPLETED through its children/checklist, the next
 * occurrence is spawned here so every completion path continues the series.
 */
export async function recalcTaskTree(db: Db, taskId: string, opts: RecalcOptions = {}): Promise<void> {
  const task = await db.task.findUnique({
    where: { id: taskId },
    select: {
      id: true,
      parentId: true,
      projectId: true,
      status: true,
      completedAt: true,
      recurrence: { select: { id: true } },
      subtasks: { where: { status: { not: "CANCELLED" } }, select: { progress: true, estimatedHours: true } },
      checklist: { select: { done: true } },
    },
  });
  if (!task) return;

  let computed: number | null = null;
  if (task.subtasks.length > 0) computed = weightedAverage(task.subtasks);
  else if (task.checklist.length > 0)
    computed = Math.round((task.checklist.filter((c) => c.done).length / task.checklist.length) * 100);

  let becameCompleted = false;
  if (computed !== null && task.status !== "CANCELLED") {
    const data: Prisma.TaskUpdateInput = { progress: computed };
    if (opts.keepStatus) {
      // honour the explicit status
    } else if (computed === 100 && task.status !== "COMPLETED") {
      becameCompleted = true;
      data.status = "COMPLETED";
      data.completedAt = new Date();
    } else if (computed < 100 && task.status === "COMPLETED") {
      data.status = "IN_PROGRESS";
      data.completedAt = null;
    } else if (computed > 0 && task.status === "NOT_STARTED") {
      data.status = "IN_PROGRESS";
    }
    await db.task.update({ where: { id: task.id }, data });
  }

  if (becameCompleted && task.recurrence) {
    const nextId = await spawnNextOccurrence(db as Prisma.TransactionClient, task.id);
    if (nextId) await recalcTaskTree(db, nextId);
  }

  if (task.parentId) await recalcTaskTree(db, task.parentId);
  else await recalcProject(db, task.projectId);
}
