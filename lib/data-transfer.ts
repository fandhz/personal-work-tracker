/**
 * Application-level JSON export / import (portable backup of all of a user's data).
 * Uploaded files are not embedded — use scripts/backup.sh for a full backup incl. files.
 */
import { z } from "zod";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";
import { isISODate, toISODate } from "./dates";
import { deleteUploads } from "./storage";
import { uniqueProjectCode } from "./task-service";

const d = (v: Date) => toISODate(v);
const dOpt = (v: Date | null) => (v ? toISODate(v) : null);
const asDate = (s: string) => new Date(`${s}T00:00:00.000Z`);

export async function exportUserData(userId: string) {
  const [user, categories, tags, projects, notes] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { name: true, timezone: true, timelineYear: true, weekStartsOn: true, weeklyCapacityHours: true, maxActiveTasks: true },
    }),
    prisma.category.findMany({ where: { ownerId: userId }, orderBy: { sortOrder: "asc" } }),
    prisma.tag.findMany({ where: { ownerId: userId } }),
    prisma.project.findMany({
      where: { ownerId: userId },
      include: {
        category: { select: { name: true } },
        milestones: true,
        attachments: { where: { kind: "LINK" } },
        tasks: {
          include: {
            tags: { select: { name: true } },
            checklist: { orderBy: { sortOrder: "asc" } },
            recurrence: true,
            comments: { orderBy: { createdAt: "asc" } },
            attachments: { where: { kind: "LINK" } },
            predecessors: { select: { predecessorId: true, type: true } },
          },
          orderBy: [{ parentId: { sort: "asc", nulls: "first" } }, { sortOrder: "asc" }],
        },
      },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.note.findMany({ where: { ownerId: userId } }),
  ]);

  return {
    app: "personal-work-tracker",
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: user,
    categories: categories.map((c) => ({ name: c.name, color: c.color, sortOrder: c.sortOrder })),
    tags: tags.map((t) => ({ name: t.name, color: t.color })),
    projects: projects.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      description: p.description,
      category: p.category?.name ?? null,
      startDate: d(p.startDate),
      endDate: d(p.endDate),
      priority: p.priority,
      status: p.status,
      progress: p.progress,
      autoProgress: p.autoProgress,
      expectedOutcome: p.expectedOutcome,
      budget: p.budget === null ? null : Number(p.budget),
      notes: p.notes,
      color: p.color,
      isSample: p.isSample,
      archived: p.archivedAt !== null,
      links: p.attachments.map((a) => ({ name: a.name, url: a.url })),
      milestones: p.milestones.map((m) => ({
        name: m.name,
        description: m.description,
        targetDate: d(m.targetDate),
        status: m.status,
        completionDate: dOpt(m.completionDate),
        notes: m.notes,
        isSample: m.isSample,
      })),
      tasks: p.tasks.map((t) => ({
        id: t.id,
        parentId: t.parentId,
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
        sortOrder: t.sortOrder,
        completedAt: t.completedAt?.toISOString() ?? null,
        tags: t.tags.map((x) => x.name),
        checklist: t.checklist.map((c) => ({ text: c.text, done: c.done })),
        recurrence: t.recurrence
          ? {
              frequency: t.recurrence.frequency,
              interval: t.recurrence.interval,
              daysOfWeek: t.recurrence.daysOfWeek,
              endDate: dOpt(t.recurrence.endDate),
              count: t.recurrence.count,
              occurrenceIndex: t.recurrence.occurrenceIndex,
              anchorDay: t.recurrence.anchorDay,
            }
          : null,
        comments: t.comments.map((c) => ({ body: c.body, createdAt: c.createdAt.toISOString() })),
        links: t.attachments.map((a) => ({ name: a.name, url: a.url })),
        predecessors: t.predecessors,
      })),
    })),
    notes: notes.map((n) => ({
      title: n.title,
      content: n.content,
      type: n.type,
      pinned: n.pinned,
      projectId: n.projectId,
      taskId: n.taskId,
      isSample: n.isSample,
    })),
  };
}

// ── Import ──────────────────────────────────────────────────
const str = z.string();
const optStr = z.string().nullable().optional();
// Real calendar dates only ("2027-13-45" is rejected with a 400, not a 500 from Prisma).
const dateStr = z.string().refine(isISODate, { message: "must be a valid date (YYYY-MM-DD)" });
const timestamp = z.string().datetime({ offset: true });
// Same rule as the link-attachment API: http(s) only, never javascript:/data:.
const link = z.object({
  name: str.max(300),
  url: str.url().max(2000).refine((u) => /^https?:\/\//i.test(u), "only http(s) links are allowed"),
});
/** Upper bounds keep a single import from monopolising the database. */
const MAX = { categories: 200, tags: 500, projects: 2_000, tasksPerProject: 5_000, items: 1_000, notes: 10_000 };

const importSchema = z.object({
  app: z.literal("personal-work-tracker"),
  version: z.literal(1),
  categories: z.array(z.object({ name: str.min(1).max(60), color: str, sortOrder: z.number().int().optional() })).max(MAX.categories).default([]),
  tags: z.array(z.object({ name: str.min(1).max(40), color: str })).max(MAX.tags).default([]),
  projects: z
    .array(
      z.object({
        id: str,
        code: str.max(32),
        name: str.min(1).max(200),
        description: optStr,
        category: optStr,
        startDate: dateStr,
        endDate: dateStr,
        priority: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]),
        status: z.enum(["NOT_STARTED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"]),
        progress: z.number().int().min(0).max(100),
        autoProgress: z.boolean().default(true),
        expectedOutcome: optStr,
        budget: z.number().nullable().optional(),
        notes: optStr,
        color: optStr,
        isSample: z.boolean().default(false),
        archived: z.boolean().default(false),
        links: z.array(link).max(MAX.items).default([]),
        milestones: z
          .array(
            z.object({
              name: str.min(1).max(200),
              description: optStr,
              targetDate: dateStr,
              status: z.enum(["PENDING", "ACHIEVED", "MISSED", "CANCELLED"]),
              completionDate: dateStr.nullable().optional(),
              notes: optStr,
              isSample: z.boolean().default(false),
            }),
          )
          .default([]),
        tasks: z
          .array(
            z.object({
              id: str,
              parentId: str.nullable(),
              name: str.min(1).max(300),
              description: optStr,
              startDate: dateStr,
              dueDate: dateStr,
              priority: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]),
              status: z.enum(["NOT_STARTED", "IN_PROGRESS", "WAITING", "ON_HOLD", "COMPLETED", "CANCELLED"]),
              progress: z.number().int().min(0).max(100),
              estimatedHours: z.number().nullable().optional(),
              actualHours: z.number().nullable().optional(),
              notes: optStr,
              reminderDaysBefore: z.number().int().nullable().optional(),
              isSample: z.boolean().default(false),
              sortOrder: z.number().int().default(0),
              completedAt: timestamp.nullable().optional(),
              tags: z.array(str).default([]),
              checklist: z.array(z.object({ text: str.min(1).max(500), done: z.boolean() })).max(MAX.items).default([]),
              recurrence: z
                .object({
                  frequency: z.enum(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"]),
                  interval: z.number().int().min(1),
                  daysOfWeek: z.array(z.number().int().min(0).max(6)),
                  endDate: dateStr.nullable().optional(),
                  count: z.number().int().nullable().optional(),
                  occurrenceIndex: z.number().int().default(1),
                  anchorDay: z.number().int().min(1).max(31).nullable().optional(),
                })
                .nullable()
                .optional(),
              comments: z.array(z.object({ body: str.min(1).max(5000), createdAt: timestamp.optional() })).max(MAX.items).default([]),
              links: z.array(link).max(MAX.items).default([]),
              predecessors: z
                .array(z.object({ predecessorId: str, type: z.enum(["FINISH_TO_START", "START_TO_START", "FINISH_TO_FINISH"]) }))
                .default([]),
            }),
          )
          .max(MAX.tasksPerProject)
          .default([]),
      }),
    )
    .max(MAX.projects)
    .default([]),
  notes: z
    .array(
      z.object({
        title: str.min(1).max(300),
        content: str.max(500_000),
        type: z.enum(["GENERAL", "MEETING", "IDEA", "DECISION", "FOLLOW_UP", "IMPORTANT", "LINK"]),
        pinned: z.boolean().default(false),
        projectId: str.nullable().optional(),
        taskId: str.nullable().optional(),
        isSample: z.boolean().default(false),
      }),
    )
    .max(MAX.notes)
    .default([]),
});

export async function importUserData(userId: string, raw: unknown, mode: "merge" | "replace") {
  const data = importSchema.parse(raw);
  // Files of attachments that "replace" deletes; removed from disk only after the commit.
  const replacedFiles =
    mode === "replace"
      ? (
          await prisma.attachment.findMany({
            where: { kind: "FILE", OR: [{ project: { ownerId: userId } }, { task: { project: { ownerId: userId } } }] },
            select: { storagePath: true },
          })
        ).map((a) => a.storagePath)
      : [];
  const result = await prisma.$transaction(
    async (tx) => {
      if (mode === "replace") {
        await tx.note.deleteMany({ where: { ownerId: userId } });
        await tx.project.deleteMany({ where: { ownerId: userId } });
        await tx.tag.deleteMany({ where: { ownerId: userId } });
        await tx.category.deleteMany({ where: { ownerId: userId } });
      }
      const catIds = new Map<string, string>();
      for (const c of data.categories) {
        const row = await tx.category.upsert({
          where: { ownerId_name: { ownerId: userId, name: c.name } },
          update: {},
          create: { ownerId: userId, name: c.name, color: /^#[0-9a-fA-F]{6}$/.test(c.color) ? c.color : "#64748b", sortOrder: c.sortOrder ?? 0 },
        });
        catIds.set(c.name, row.id);
      }
      const tagIds = new Map<string, string>();
      for (const t of data.tags) {
        const row = await tx.tag.upsert({
          where: { ownerId_name: { ownerId: userId, name: t.name } },
          update: {},
          create: { ownerId: userId, name: t.name, color: /^#[0-9a-fA-F]{6}$/.test(t.color) ? t.color : "#64748b" },
        });
        tagIds.set(t.name, row.id);
      }

      const projectMap = new Map<string, string>();
      const taskMap = new Map<string, string>();
      let tasksCreated = 0;
      for (const [pi, p] of data.projects.entries()) {
        const code = await uniqueProjectCode(tx as unknown as Parameters<typeof uniqueProjectCode>[0], userId, p.code);
        const proj = await tx.project.create({
          data: {
            ownerId: userId,
            code,
            name: p.name,
            description: p.description ?? null,
            categoryId: p.category ? (catIds.get(p.category) ?? null) : null,
            startDate: asDate(p.startDate),
            endDate: asDate(p.endDate),
            priority: p.priority,
            status: p.status,
            progress: p.progress,
            autoProgress: p.autoProgress,
            expectedOutcome: p.expectedOutcome ?? null,
            budget: p.budget ?? null,
            notes: p.notes ?? null,
            color: p.color && /^#[0-9a-fA-F]{6}$/.test(p.color) ? p.color : null,
            isSample: p.isSample,
            archivedAt: p.archived ? new Date() : null,
            sortOrder: pi,
            milestones: {
              create: p.milestones.map((m) => ({
                name: m.name,
                description: m.description ?? null,
                targetDate: asDate(m.targetDate),
                status: m.status,
                completionDate: m.completionDate ? asDate(m.completionDate) : null,
                notes: m.notes ?? null,
                isSample: m.isSample,
              })),
            },
            attachments: { create: p.links.map((l) => ({ kind: "LINK" as const, name: l.name, url: l.url })) },
          },
        });
        projectMap.set(p.id, proj.id);
        // parents first
        const ordered = [...p.tasks].sort((a, b) => Number(!!a.parentId) - Number(!!b.parentId));
        for (const t of ordered) {
          const created = await tx.task.create({
            data: {
              projectId: proj.id,
              parentId: t.parentId ? (taskMap.get(t.parentId) ?? null) : null,
              name: t.name,
              description: t.description ?? null,
              startDate: asDate(t.startDate),
              dueDate: asDate(t.dueDate),
              priority: t.priority,
              status: t.status,
              progress: t.progress,
              estimatedHours: t.estimatedHours ?? null,
              actualHours: t.actualHours ?? null,
              notes: t.notes ?? null,
              reminderDaysBefore: t.reminderDaysBefore ?? null,
              isSample: t.isSample,
              sortOrder: t.sortOrder,
              completedAt: t.completedAt ? new Date(t.completedAt) : null,
              tags: { connect: t.tags.filter((n) => tagIds.has(n)).map((n) => ({ id: tagIds.get(n)! })) },
              checklist: { create: t.checklist.map((c, i) => ({ text: c.text, done: c.done, sortOrder: i })) },
              recurrence: t.recurrence
                ? {
                    create: {
                      frequency: t.recurrence.frequency,
                      interval: t.recurrence.interval,
                      daysOfWeek: t.recurrence.daysOfWeek,
                      endDate: t.recurrence.endDate ? asDate(t.recurrence.endDate) : null,
                      count: t.recurrence.count ?? null,
                      occurrenceIndex: t.recurrence.occurrenceIndex,
                      anchorDay: t.recurrence.anchorDay ?? null,
                    },
                  }
                : undefined,
              comments: {
                create: t.comments.map((c) => ({
                  authorId: userId,
                  body: c.body,
                  createdAt: c.createdAt ? new Date(c.createdAt) : undefined,
                })),
              },
              attachments: { create: t.links.map((l) => ({ kind: "LINK" as const, name: l.name, url: l.url })) },
            },
          });
          taskMap.set(t.id, created.id);
          tasksCreated++;
        }
      }
      // dependencies
      for (const p of data.projects) {
        for (const t of p.tasks) {
          for (const pre of t.predecessors) {
            const a = taskMap.get(pre.predecessorId);
            const b = taskMap.get(t.id);
            if (a && b) {
              await tx.taskDependency.upsert({
                where: { predecessorId_successorId: { predecessorId: a, successorId: b } },
                update: {},
                create: { predecessorId: a, successorId: b, type: pre.type },
              });
            }
          }
        }
      }
      for (const n of data.notes) {
        await tx.note.create({
          data: {
            ownerId: userId,
            title: n.title,
            content: n.content,
            type: n.type,
            pinned: n.pinned,
            isSample: n.isSample,
            projectId: n.projectId ? (projectMap.get(n.projectId) ?? null) : null,
            taskId: n.taskId ? (taskMap.get(n.taskId) ?? null) : null,
          },
        });
      }
      return { projects: projectMap.size, tasks: tasksCreated, notes: data.notes.length };
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
  await deleteUploads(replacedFiles);
  return result;
}

export type Db = PrismaClient;
