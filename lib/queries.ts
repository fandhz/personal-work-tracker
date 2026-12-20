/**
 * Server-side data loaders + serializers (Prisma rows → plain DTOs for client components).
 */
import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import type { CurrentUser } from "./session";
import { addDays, diffDays, endOfYear, startOfYear, toISODate, todayISO } from "./dates";
import type {
  AttachmentDTO,
  CategoryDTO,
  GanttDependency,
  GanttProject,
  GanttTask,
  MilestoneDTO,
  NoteDTO,
  ProjectDTO,
  ProjectOption,
  RecurrenceDTO,
  ReminderDTO,
  TagDTO,
  TaskDTO,
  TaskDetailDTO,
} from "./types";
import { PRIORITY_RANK } from "./constants";

export const DEFAULT_COLOR = "#6366f1";
const d = (v: Date) => toISODate(v);
const dOpt = (v: Date | null | undefined) => (v ? toISODate(v) : null);
const ts = (v: Date | null | undefined) => (v ? v.toISOString() : null);

// ── Includes ────────────────────────────────────────────────
export const taskInclude = {
  project: { select: { id: true, name: true, code: true, color: true, category: { select: { id: true, name: true, color: true } } } },
  parent: { select: { id: true, name: true } },
  tags: { select: { id: true, name: true, color: true } },
  subtasks: { select: { status: true } },
  checklist: { select: { done: true } },
  recurrence: true,
} satisfies Prisma.TaskInclude;
type TaskRow = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;

export const projectInclude = {
  category: { select: { id: true, name: true, color: true } },
  tasks: { select: { status: true, dueDate: true, parentId: true } },
  _count: { select: { milestones: true } },
} satisfies Prisma.ProjectInclude;
type ProjectRow = Prisma.ProjectGetPayload<{ include: typeof projectInclude }>;

export const milestoneInclude = {
  project: { select: { id: true, name: true, code: true, color: true, category: { select: { color: true } } } },
} satisfies Prisma.MilestoneInclude;
type MilestoneRow = Prisma.MilestoneGetPayload<{ include: typeof milestoneInclude }>;

export const noteInclude = {
  project: { select: { id: true, name: true } },
  task: { select: { id: true, name: true } },
} satisfies Prisma.NoteInclude;
type NoteRow = Prisma.NoteGetPayload<{ include: typeof noteInclude }>;

// ── Serializers ─────────────────────────────────────────────
export function projectColor(p: { color: string | null; category?: { color: string } | null }) {
  return p.color ?? p.category?.color ?? DEFAULT_COLOR;
}

export function toRecurrenceDTO(r: TaskRow["recurrence"]): RecurrenceDTO | null {
  if (!r) return null;
  return {
    frequency: r.frequency,
    interval: r.interval,
    daysOfWeek: r.daysOfWeek,
    endDate: dOpt(r.endDate),
    count: r.count,
    occurrenceIndex: r.occurrenceIndex,
    anchorDay: r.anchorDay,
  };
}

export function toTaskDTO(t: TaskRow): TaskDTO {
  return {
    id: t.id,
    projectId: t.projectId,
    projectName: t.project.name,
    projectCode: t.project.code,
    projectColor: projectColor(t.project),
    categoryId: t.project.category?.id ?? null,
    categoryName: t.project.category?.name ?? null,
    parentId: t.parentId,
    parentName: t.parent?.name ?? null,
    name: t.name,
    description: t.description,
    startDate: d(t.startDate),
    dueDate: d(t.dueDate),
    priority: t.priority,
    status: t.status,
    progress: t.progress,
    estimatedHours: t.estimatedHours,
    actualHours: t.actualHours,
    notes: t.notes,
    reminderDaysBefore: t.reminderDaysBefore,
    isSample: t.isSample,
    completedAt: ts(t.completedAt),
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    tags: t.tags,
    subtaskCount: t.subtasks.length,
    subtaskDoneCount: t.subtasks.filter((s) => s.status === "COMPLETED").length,
    checklistTotal: t.checklist.length,
    checklistDone: t.checklist.filter((c) => c.done).length,
    recurrence: toRecurrenceDTO(t.recurrence),
  };
}

export function toProjectDTO(p: ProjectRow, today: string): ProjectDTO {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    description: p.description,
    categoryId: p.categoryId,
    categoryName: p.category?.name ?? null,
    color: projectColor(p),
    customColor: p.color,
    startDate: d(p.startDate),
    endDate: d(p.endDate),
    priority: p.priority,
    status: p.status,
    progress: p.progress,
    autoProgress: p.autoProgress,
    expectedOutcome: p.expectedOutcome,
    budget: p.budget === null ? null : Number(p.budget),
    notes: p.notes,
    isSample: p.isSample,
    archived: p.archivedAt !== null,
    completedAt: ts(p.completedAt),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    taskCount: p.tasks.length,
    completedTaskCount: p.tasks.filter((t) => t.status === "COMPLETED").length,
    overdueTaskCount: p.tasks.filter(
      (t) => t.status !== "COMPLETED" && t.status !== "CANCELLED" && d(t.dueDate) < today,
    ).length,
    milestoneCount: p._count.milestones,
  };
}

export function toMilestoneDTO(m: MilestoneRow): MilestoneDTO {
  return {
    id: m.id,
    projectId: m.projectId,
    projectName: m.project.name,
    projectCode: m.project.code,
    projectColor: projectColor(m.project),
    name: m.name,
    description: m.description,
    targetDate: d(m.targetDate),
    status: m.status,
    completionDate: dOpt(m.completionDate),
    notes: m.notes,
    isSample: m.isSample,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  };
}

export function toNoteDTO(n: NoteRow): NoteDTO {
  return {
    id: n.id,
    title: n.title,
    content: n.content,
    type: n.type,
    pinned: n.pinned,
    projectId: n.projectId,
    projectName: n.project?.name ?? null,
    taskId: n.taskId,
    taskName: n.task?.name ?? null,
    isSample: n.isSample,
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
  };
}

export function toAttachmentDTO(a: {
  id: string;
  kind: "FILE" | "LINK";
  name: string;
  url: string | null;
  mimeType: string | null;
  size: number | null;
  createdAt: Date;
}): AttachmentDTO {
  return {
    id: a.id,
    kind: a.kind,
    name: a.name,
    url: a.kind === "LINK" ? a.url : `/api/attachments/${a.id}`,
    mimeType: a.mimeType,
    size: a.size,
    createdAt: a.createdAt.toISOString(),
  };
}

// ── Ownership helpers ───────────────────────────────────────
export const ownedTask = (userId: string) => ({ project: { ownerId: userId } }) satisfies Prisma.TaskWhereInput;
export const activeOwnedTask = (userId: string) =>
  ({ project: { ownerId: userId, archivedAt: null } }) satisfies Prisma.TaskWhereInput;

// ── Loaders ─────────────────────────────────────────────────
export async function listCategories(userId: string): Promise<CategoryDTO[]> {
  const rows = await prisma.category.findMany({
    where: { ownerId: userId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { projects: true } } },
  });
  return rows.map((c) => ({ id: c.id, name: c.name, color: c.color, sortOrder: c.sortOrder, projectCount: c._count.projects }));
}

export async function listTags(userId: string): Promise<TagDTO[]> {
  const rows = await prisma.tag.findMany({
    where: { ownerId: userId },
    orderBy: { name: "asc" },
    include: { _count: { select: { tasks: true } } },
  });
  return rows.map((t) => ({ id: t.id, name: t.name, color: t.color, taskCount: t._count.tasks }));
}

export async function listProjectOptions(userId: string): Promise<ProjectOption[]> {
  const rows = await prisma.project.findMany({
    where: { ownerId: userId, archivedAt: null },
    orderBy: [{ startDate: "asc" }, { name: "asc" }],
    select: { id: true, name: true, code: true, color: true, startDate: true, endDate: true, category: { select: { color: true } } },
  });
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    code: p.code,
    color: projectColor(p),
    startDate: d(p.startDate),
    endDate: d(p.endDate),
  }));
}

export async function listProjects(user: CurrentUser, opts: { includeArchived?: boolean } = {}): Promise<ProjectDTO[]> {
  const today = todayISO(user.timezone);
  const rows = await prisma.project.findMany({
    where: { ownerId: user.id, ...(opts.includeArchived ? {} : { archivedAt: null }) },
    include: projectInclude,
    orderBy: [{ sortOrder: "asc" }, { startDate: "asc" }, { name: "asc" }],
  });
  return rows.map((p) => toProjectDTO(p, today));
}

export async function getProject(user: CurrentUser, id: string): Promise<ProjectDTO | null> {
  const p = await prisma.project.findFirst({ where: { id, ownerId: user.id }, include: projectInclude });
  return p ? toProjectDTO(p, todayISO(user.timezone)) : null;
}

export async function listTasks(
  user: CurrentUser,
  where: Prisma.TaskWhereInput = {},
  opts: { includeArchived?: boolean } = {},
): Promise<TaskDTO[]> {
  const rows = await prisma.task.findMany({
    where: { AND: [opts.includeArchived ? ownedTask(user.id) : activeOwnedTask(user.id), where] },
    include: taskInclude,
    orderBy: [{ dueDate: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return rows.map(toTaskDTO);
}

export async function getTaskDetail(user: CurrentUser, id: string): Promise<TaskDetailDTO | null> {
  const t = await prisma.task.findFirst({
    where: { id, ...ownedTask(user.id) },
    include: {
      ...taskInclude,
      checklist: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      predecessors: {
        include: { predecessor: { select: { id: true, name: true, status: true, startDate: true, dueDate: true } } },
      },
      successors: {
        include: { successor: { select: { id: true, name: true, status: true, startDate: true, dueDate: true } } },
      },
      comments: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } } } },
      attachments: { orderBy: { createdAt: "desc" } },
      notesList: { orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }], include: noteInclude },
    },
  });
  if (!t) return null;
  const subtasks = await prisma.task.findMany({
    where: { parentId: t.id },
    include: taskInclude,
    orderBy: [{ sortOrder: "asc" }, { startDate: "asc" }, { createdAt: "asc" }],
  });
  const base = toTaskDTO({ ...t, checklist: t.checklist.map((c) => ({ done: c.done })) } as unknown as TaskRow);
  return {
    ...base,
    subtasks: subtasks.map(toTaskDTO),
    checklist: t.checklist.map((c) => ({ id: c.id, text: c.text, done: c.done, sortOrder: c.sortOrder })),
    predecessors: t.predecessors.map((p) => ({
      id: p.id,
      type: p.type,
      task: { ...p.predecessor, startDate: d(p.predecessor.startDate), dueDate: d(p.predecessor.dueDate) },
    })),
    successors: t.successors.map((s) => ({
      id: s.id,
      type: s.type,
      task: { ...s.successor, startDate: d(s.successor.startDate), dueDate: d(s.successor.dueDate) },
    })),
    comments: t.comments.map((c) => ({ id: c.id, body: c.body, authorName: c.author.name, createdAt: c.createdAt.toISOString() })),
    attachments: t.attachments.map(toAttachmentDTO),
    notesList: t.notesList.map(toNoteDTO),
  };
}

export async function listMilestones(user: CurrentUser, where: Prisma.MilestoneWhereInput = {}): Promise<MilestoneDTO[]> {
  const rows = await prisma.milestone.findMany({
    where: { AND: [{ project: { ownerId: user.id, archivedAt: null } }, where] },
    include: milestoneInclude,
    orderBy: [{ targetDate: "asc" }, { name: "asc" }],
  });
  return rows.map(toMilestoneDTO);
}

export async function listNotes(user: CurrentUser, where: Prisma.NoteWhereInput = {}): Promise<NoteDTO[]> {
  const rows = await prisma.note.findMany({
    where: { AND: [{ ownerId: user.id }, where] },
    include: noteInclude,
    orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
  });
  return rows.map(toNoteDTO);
}

export async function listProjectAttachments(projectId: string): Promise<AttachmentDTO[]> {
  const rows = await prisma.attachment.findMany({ where: { projectId }, orderBy: { createdAt: "desc" } });
  return rows.map(toAttachmentDTO);
}

/** Reminders: overdue tasks + tasks inside their reminder window (default 3 days for High/Critical). */
export async function getReminders(user: CurrentUser): Promise<ReminderDTO[]> {
  const today = todayISO(user.timezone);
  const horizon = addDays(today, 30);
  const rows = await prisma.task.findMany({
    where: {
      ...activeOwnedTask(user.id),
      status: { notIn: ["COMPLETED", "CANCELLED"] },
      dueDate: { lte: new Date(horizon) },
    },
    select: {
      id: true,
      name: true,
      dueDate: true,
      priority: true,
      reminderDaysBefore: true,
      project: { select: { name: true } },
    },
    orderBy: { dueDate: "asc" },
    take: 200,
  });
  const out: ReminderDTO[] = [];
  for (const r of rows) {
    const due = d(r.dueDate);
    const daysLeft = diffDays(today, due);
    const window =
      r.reminderDaysBefore ?? (r.priority === "CRITICAL" || r.priority === "HIGH" ? 3 : 1);
    if (daysLeft < 0) out.push({ id: r.id, name: r.name, projectName: r.project.name, dueDate: due, kind: "overdue", daysLeft });
    else if (daysLeft === 0) out.push({ id: r.id, name: r.name, projectName: r.project.name, dueDate: due, kind: "due-today", daysLeft });
    else if (daysLeft <= window)
      out.push({ id: r.id, name: r.name, projectName: r.project.name, dueDate: due, kind: "upcoming", daysLeft });
  }
  return out.slice(0, 50);
}

// ── Timeline ────────────────────────────────────────────────
export async function getTimelineData(user: CurrentUser, year: number, opts: { projectId?: string } = {}) {
  const yStart = new Date(startOfYear(year));
  const yEnd = new Date(endOfYear(year));
  const projects = await prisma.project.findMany({
    where: opts.projectId
      ? { ownerId: user.id, id: opts.projectId }
      : { ownerId: user.id, archivedAt: null, startDate: { lte: yEnd }, endDate: { gte: yStart } },
    include: {
      category: { select: { id: true, name: true, color: true } },
      milestones: { orderBy: { targetDate: "asc" } },
      tasks: {
        orderBy: [{ sortOrder: "asc" }, { startDate: "asc" }, { createdAt: "asc" }],
        include: { checklist: { select: { done: true } }, recurrence: { select: { id: true } } },
      },
    },
    orderBy: [{ sortOrder: "asc" }, { startDate: "asc" }, { name: "asc" }],
  });

  const ganttProjects: GanttProject[] = projects.map((p) => {
    const toGT = (t: (typeof p.tasks)[number]): GanttTask => ({
      id: t.id,
      projectId: t.projectId,
      parentId: t.parentId,
      name: t.name,
      status: t.status,
      priority: t.priority,
      progress: t.progress,
      startDate: d(t.startDate),
      dueDate: d(t.dueDate),
      recurring: !!t.recurrence,
      checklistDone: t.checklist.filter((c) => c.done).length,
      checklistTotal: t.checklist.length,
      children: [],
    });
    const byId = new Map(p.tasks.map((t) => [t.id, toGT(t)]));
    const roots: GanttTask[] = [];
    for (const t of p.tasks) {
      const node = byId.get(t.id)!;
      if (t.parentId && byId.has(t.parentId)) byId.get(t.parentId)!.children.push(node);
      else roots.push(node);
    }
    return {
      id: p.id,
      code: p.code,
      name: p.name,
      color: projectColor(p),
      categoryId: p.categoryId,
      categoryName: p.category?.name ?? null,
      status: p.status,
      priority: p.priority,
      progress: p.progress,
      startDate: d(p.startDate),
      endDate: d(p.endDate),
      isSample: p.isSample,
      tasks: roots,
      milestones: p.milestones.map((m) => ({
        id: m.id,
        projectId: m.projectId,
        name: m.name,
        targetDate: d(m.targetDate),
        status: m.status,
      })),
    };
  });

  const taskIds = projects.flatMap((p) => p.tasks.map((t) => t.id));
  const deps = taskIds.length
    ? await prisma.taskDependency.findMany({
        where: { predecessorId: { in: taskIds }, successorId: { in: taskIds } },
        select: { id: true, predecessorId: true, successorId: true },
      })
    : [];
  return { projects: ganttProjects, dependencies: deps as GanttDependency[] };
}

export function sortTasksByPriority<T extends { priority: TaskDTO["priority"]; dueDate: string }>(tasks: T[]) {
  return [...tasks].sort(
    (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.dueDate.localeCompare(b.dueDate),
  );
}
