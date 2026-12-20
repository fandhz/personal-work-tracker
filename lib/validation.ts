import { z } from "zod";
import {
  MILESTONE_STATUSES,
  NOTE_TYPES,
  PRIORITIES,
  PROJECT_STATUSES,
  RECURRENCE_FREQUENCIES,
  TASK_STATUSES,
} from "./constants";
import { isISODate, isValidTimeZone } from "./dates";

export const isoDate = z.string().refine(isISODate, { message: "must be a valid date (YYYY-MM-DD)" });
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "must be a hex color like #4f46e5");
const optionalText = (max: number) =>
  z
    .string()
    .max(max)
    .transform((s) => (s.trim() === "" ? null : s))
    .nullable()
    .optional();
const id = z.string().min(1).max(64);

// ── Projects ────────────────────────────────────────────────
const projectBase = {
  name: z.string().trim().min(1, "is required").max(200),
  code: z
    .string()
    .trim()
    .max(32)
    .regex(/^[A-Za-z0-9_-]*$/, "may only contain letters, digits, - and _")
    .optional(),
  categoryId: id.nullable().optional(),
  description: optionalText(5000),
  startDate: isoDate,
  endDate: isoDate,
  priority: z.enum(PRIORITIES).default("MEDIUM"),
  status: z.enum(PROJECT_STATUSES).default("NOT_STARTED"),
  progress: z.number().int().min(0).max(100).default(0),
  autoProgress: z.boolean().default(true),
  expectedOutcome: optionalText(5000),
  budget: z.number().min(0).max(1e12).nullable().optional(),
  notes: optionalText(20000),
  color: hexColor.nullable().optional(),
};

export const projectCreateSchema = z
  .object(projectBase)
  .refine((v) => v.endDate >= v.startDate, { message: "End date must be on or after start date", path: ["endDate"] });

export const projectUpdateSchema = z
  .object({
    ...projectBase,
    priority: z.enum(PRIORITIES),
    status: z.enum(PROJECT_STATUSES),
    progress: z.number().int().min(0).max(100),
    autoProgress: z.boolean(),
  })
  .partial();

export const shiftSchema = z.object({ days: z.number().int().min(-3660).max(3660) });

// ── Tasks ───────────────────────────────────────────────────
const taskBase = {
  projectId: id,
  parentId: id.nullable().optional(),
  name: z.string().trim().min(1, "is required").max(300),
  description: optionalText(10000),
  startDate: isoDate,
  dueDate: isoDate,
  priority: z.enum(PRIORITIES).default("MEDIUM"),
  status: z.enum(TASK_STATUSES).default("NOT_STARTED"),
  progress: z.number().int().min(0).max(100).default(0),
  estimatedHours: z.number().min(0).max(10000).nullable().optional(),
  actualHours: z.number().min(0).max(10000).nullable().optional(),
  notes: optionalText(20000),
  reminderDaysBefore: z.number().int().min(0).max(365).nullable().optional(),
  tagIds: z.array(id).max(50).optional(),
};

export const taskCreateSchema = z
  .object(taskBase)
  .refine((v) => v.dueDate >= v.startDate, { message: "Due date must be on or after start date", path: ["dueDate"] });

export const taskUpdateSchema = z
  .object({
    ...taskBase,
    priority: z.enum(PRIORITIES),
    status: z.enum(TASK_STATUSES),
    progress: z.number().int().min(0).max(100),
  })
  .omit({ parentId: true })
  .partial();

export const checklistCreateSchema = z.object({ text: z.string().trim().min(1).max(500) });
export const checklistUpdateSchema = z
  .object({ text: z.string().trim().min(1).max(500), done: z.boolean(), sortOrder: z.number().int() })
  .partial();

export const dependencyCreateSchema = z.object({
  predecessorId: id,
  type: z.enum(["FINISH_TO_START", "START_TO_START", "FINISH_TO_FINISH"]).default("FINISH_TO_START"),
});

export const recurrenceSchema = z
  .object({
    frequency: z.enum(RECURRENCE_FREQUENCIES),
    interval: z.number().int().min(1).max(365).default(1),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).default([]),
    endDate: isoDate.nullable().optional(),
    count: z.number().int().min(1).max(1000).nullable().optional(),
  })
  .nullable();

export const commentCreateSchema = z.object({ body: z.string().trim().min(1).max(5000) });

// ── Milestones ──────────────────────────────────────────────
const milestoneBase = {
  projectId: id,
  name: z.string().trim().min(1, "is required").max(200),
  description: optionalText(5000),
  targetDate: isoDate,
  status: z.enum(MILESTONE_STATUSES).default("PENDING"),
  completionDate: isoDate.nullable().optional(),
  notes: optionalText(10000),
};
export const milestoneCreateSchema = z.object(milestoneBase);
export const milestoneUpdateSchema = z
  .object({ ...milestoneBase, status: z.enum(MILESTONE_STATUSES) })
  .partial();

// ── Categories / Tags ───────────────────────────────────────
export const categorySchema = z.object({
  name: z.string().trim().min(1).max(60),
  color: hexColor,
  sortOrder: z.number().int().optional(),
});
export const tagSchema = z.object({ name: z.string().trim().min(1).max(40), color: hexColor.optional() });

// ── Notes ───────────────────────────────────────────────────
export const noteCreateSchema = z.object({
  title: z.string().trim().min(1, "is required").max(300),
  content: z.string().max(500_000).default(""),
  type: z.enum(NOTE_TYPES).default("GENERAL"),
  projectId: id.nullable().optional(),
  taskId: id.nullable().optional(),
  pinned: z.boolean().default(false),
});
export const noteUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(300),
    content: z.string().max(500_000),
    type: z.enum(NOTE_TYPES),
    projectId: id.nullable(),
    taskId: id.nullable(),
    pinned: z.boolean(),
  })
  .partial();

// ── Attachments ─────────────────────────────────────────────
export const linkAttachmentSchema = z
  .object({
    name: z.string().trim().min(1).max(300),
    url: z
      .string()
      .trim()
      .url()
      .max(2000)
      .refine((u) => /^https?:\/\//i.test(u), "must start with http:// or https://"),
    projectId: id.nullable().optional(),
    taskId: id.nullable().optional(),
  })
  .refine((v) => v.projectId || v.taskId, { message: "projectId or taskId is required" });

// ── Settings / account ─────────────────────────────────────
export const settingsSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    email: z.string().trim().email().max(200),
    timezone: z.string().refine(isValidTimeZone, "must be a valid IANA timezone"),
    timelineYear: z.number().int().min(2000).max(2100),
    weekStartsOn: z.union([z.literal(0), z.literal(1)]),
    weeklyCapacityHours: z.number().int().min(1).max(168),
    maxActiveTasks: z.number().int().min(1).max(200),
    /** Required when changing the login email. */
    currentPassword: z.string().min(1).max(200),
  })
  .partial();

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(12, "must be at least 12 characters").max(200),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(1).max(200),
});
