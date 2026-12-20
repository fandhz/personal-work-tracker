/**
 * Analytics engine: dashboard metrics, workload, and reports — computed from live DB data.
 */
import { prisma } from "./prisma";
import type { CurrentUser } from "./session";
import {
  DAY_MS,
  MONTHS_SHORT,
  addDays,
  dayNumber,
  diffDays,
  endOfYear,
  fromDayNumber,
  isoWeek,
  monthOf,
  quarterOf,
  startOfWeek,
  startOfYear,
  toISODate,
  todayISO,
  yearOf,
  type ISODate,
} from "./dates";
import {
  DEADLINE_CLUSTER_THRESHOLD,
  PRIORITIES,
  PRIORITY_RANK,
  PROJECT_STATUSES,
  TASK_STATUSES,
  workloadLevel,
  type PriorityValue,
  type ProjectStatusValue,
  type TaskStatusValue,
  type WorkloadLevelKey,
} from "./constants";
import { projectColor } from "./queries";
import { clamp, pct } from "./utils";

export interface ATask {
  id: string;
  name: string;
  projectId: string;
  projectName: string;
  projectColor: string;
  parentId: string | null;
  hasChildren: boolean;
  status: TaskStatusValue;
  priority: PriorityValue;
  progress: number;
  startDate: ISODate;
  dueDate: ISODate;
  estimatedHours: number | null;
  actualHours: number | null;
  completedOn: ISODate | null;
  updatedAt: string;
  isSample: boolean;
}

export interface AProject {
  id: string;
  code: string;
  name: string;
  color: string;
  status: ProjectStatusValue;
  priority: PriorityValue;
  progress: number;
  startDate: ISODate;
  endDate: ISODate;
  updatedAt: string;
  isSample: boolean;
  categoryName: string | null;
  delayed: boolean;
  expectedProgress: number;
}

export interface AMilestone {
  id: string;
  name: string;
  projectId: string;
  projectName: string;
  projectColor: string;
  targetDate: ISODate;
  status: "PENDING" | "ACHIEVED" | "MISSED" | "CANCELLED";
}

export interface WeekLoad {
  index: number;
  label: string;
  weekStart: ISODate;
  weekEnd: ISODate;
  month: number;
  hours: number;
  activeTasks: number;
  deadlines: number;
  ratio: number;
  level: WorkloadLevelKey;
  levelLabel: string;
  deadlineCluster: boolean;
}

const isDone = (s: TaskStatusValue) => s === "COMPLETED" || s === "CANCELLED";

function dateInTz(d: Date, timeZone: string): ISODate {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  } catch {
    return toISODate(d);
  }
}

export async function loadAnalyticsData(user: CurrentUser) {
  const today = todayISO(user.timezone);
  const [projectsRaw, tasksRaw, milestonesRaw] = await Promise.all([
    prisma.project.findMany({
      where: { ownerId: user.id, archivedAt: null },
      select: {
        id: true, code: true, name: true, color: true, status: true, priority: true, progress: true,
        startDate: true, endDate: true, updatedAt: true, isSample: true,
        category: { select: { name: true, color: true } },
      },
      orderBy: [{ startDate: "asc" }, { name: "asc" }],
    }),
    prisma.task.findMany({
      where: { project: { ownerId: user.id, archivedAt: null } },
      select: {
        id: true, name: true, projectId: true, parentId: true, status: true, priority: true, progress: true,
        startDate: true, dueDate: true, estimatedHours: true, actualHours: true, completedAt: true,
        updatedAt: true, isSample: true,
        _count: { select: { subtasks: true } },
        project: { select: { name: true, color: true, category: { select: { color: true } } } },
      },
    }),
    prisma.milestone.findMany({
      where: { project: { ownerId: user.id, archivedAt: null } },
      select: {
        id: true, name: true, projectId: true, targetDate: true, status: true,
        project: { select: { name: true, color: true, category: { select: { color: true } } } },
      },
      orderBy: { targetDate: "asc" },
    }),
  ]);

  const projects: AProject[] = projectsRaw.map((p) => {
    const start = toISODate(p.startDate);
    const end = toISODate(p.endDate);
    const span = diffDays(start, end) + 1;
    const elapsed = clamp(diffDays(start, today) + 1, 0, span);
    const expectedProgress = span > 0 ? Math.round((elapsed / span) * 100) : 0;
    const open = p.status !== "COMPLETED" && p.status !== "CANCELLED";
    const delayed = open && (end < today || (expectedProgress - p.progress >= 25 && today >= start));
    return {
      id: p.id, code: p.code, name: p.name, color: projectColor(p), status: p.status, priority: p.priority,
      progress: p.progress, startDate: start, endDate: end, updatedAt: p.updatedAt.toISOString(),
      isSample: p.isSample, categoryName: p.category?.name ?? null, delayed, expectedProgress,
    };
  });

  const tasks: ATask[] = tasksRaw.map((t) => ({
    id: t.id, name: t.name, projectId: t.projectId, projectName: t.project.name, projectColor: projectColor(t.project),
    parentId: t.parentId, hasChildren: t._count.subtasks > 0, status: t.status, priority: t.priority,
    progress: t.progress, startDate: toISODate(t.startDate), dueDate: toISODate(t.dueDate),
    estimatedHours: t.estimatedHours, actualHours: t.actualHours,
    completedOn: t.completedAt ? dateInTz(t.completedAt, user.timezone) : null,
    updatedAt: t.updatedAt.toISOString(), isSample: t.isSample,
  }));

  const milestones: AMilestone[] = milestonesRaw.map((m) => ({
    id: m.id, name: m.name, projectId: m.projectId, projectName: m.project.name, projectColor: projectColor(m.project),
    targetDate: toISODate(m.targetDate), status: m.status,
  }));

  return { today, projects, tasks, milestones };
}

export type AnalyticsData = Awaited<ReturnType<typeof loadAnalyticsData>>;

// ── Summary ─────────────────────────────────────────────────
export function summarize({ today, projects, tasks }: AnalyticsData) {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === "COMPLETED").length;
  const cancelled = tasks.filter((t) => t.status === "CANCELLED").length;
  const inProgress = tasks.filter((t) => t.status === "IN_PROGRESS").length;
  const pending = tasks.filter((t) => ["NOT_STARTED", "WAITING", "ON_HOLD"].includes(t.status)).length;
  const overdue = tasks.filter((t) => !isDone(t.status) && t.dueDate < today).length;
  const in14 = addDays(today, 14);
  const upcoming = tasks.filter((t) => !isDone(t.status) && t.dueDate >= today && t.dueDate <= in14).length;
  const completionRate = pct(completed, total - cancelled);
  const avgProjectProgress = projects.length
    ? Math.round(projects.filter((p) => p.status !== "CANCELLED").reduce((s, p) => s + p.progress, 0) /
        Math.max(1, projects.filter((p) => p.status !== "CANCELLED").length))
    : 0;
  return {
    totalProjects: projects.length,
    activeProjects: projects.filter((p) => p.status === "IN_PROGRESS").length,
    totalTasks: total,
    completed,
    inProgress,
    pending,
    overdue,
    upcoming,
    completionRate,
    avgProjectProgress,
  };
}

export function statusDistribution(tasks: ATask[]) {
  return TASK_STATUSES.map((s) => ({ status: s, count: tasks.filter((t) => t.status === s).length }));
}

export function projectStatusDistribution(projects: AProject[]) {
  return PROJECT_STATUSES.map((s) => ({ status: s, count: projects.filter((p) => p.status === s).length }));
}

// ── Monthly / Quarterly ─────────────────────────────────────
export function monthlyStats({ tasks, projects, today }: AnalyticsData, year: number) {
  return MONTHS_SHORT.map((label, m) => {
    const due = tasks.filter((t) => yearOf(t.dueDate) === year && monthOf(t.dueDate) === m);
    const completedDue = due.filter((t) => t.status === "COMPLETED").length;
    const completedIn = tasks.filter((t) => t.completedOn && yearOf(t.completedOn) === year && monthOf(t.completedOn) === m).length;
    const overdue = due.filter((t) => !isDone(t.status) && t.dueDate < today).length;
    const hours = due.reduce((s, t) => s + (t.estimatedHours ?? 0), 0);
    const monthStart = `${year}-${String(m + 1).padStart(2, "0")}-01`;
    const monthEnd = toISODate(new Date(Date.UTC(year, m + 1, 0)));
    const activeProjects = projects.filter((p) => p.startDate <= monthEnd && p.endDate >= monthStart);
    const projectProgress = activeProjects.length
      ? Math.round(activeProjects.reduce((s, p) => s + p.progress, 0) / activeProjects.length)
      : 0;
    return {
      month: m,
      label,
      total: due.length,
      completed: completedDue,
      completedInMonth: completedIn,
      pending: due.length - completedDue - due.filter((t) => t.status === "CANCELLED").length,
      overdue,
      hours: Math.round(hours * 10) / 10,
      rate: pct(completedDue, due.length - due.filter((t) => t.status === "CANCELLED").length),
      activeProjects: activeProjects.length,
      projectProgress,
    };
  });
}

export function quarterlyStats(data: AnalyticsData, year: number) {
  const { tasks, milestones, projects } = data;
  return [1, 2, 3, 4].map((q) => {
    const due = tasks.filter((t) => yearOf(t.dueDate) === year && quarterOf(t.dueDate) === q);
    const relevant = due.filter((t) => t.status !== "CANCELLED");
    const completed = relevant.filter((t) => t.status === "COMPLETED").length;
    const ms = milestones.filter((m) => yearOf(m.targetDate) === year && quarterOf(m.targetDate) === q);
    const projectsEnding = projects.filter((p) => yearOf(p.endDate) === year && quarterOf(p.endDate) === q);
    return {
      quarter: `Q${q}`,
      tasks: relevant.length,
      completed,
      overdue: relevant.filter((t) => !isDone(t.status) && t.dueDate < data.today).length,
      rate: pct(completed, relevant.length),
      milestones: ms.length,
      milestonesAchieved: ms.filter((m) => m.status === "ACHIEVED").length,
      projectsEnding: projectsEnding.length,
      projectsCompleted: projectsEnding.filter((p) => p.status === "COMPLETED").length,
      estimatedHours: Math.round(relevant.reduce((s, t) => s + (t.estimatedHours ?? 0), 0)),
    };
  });
}

// ── Workload ────────────────────────────────────────────────
export function weeklyWorkload(data: AnalyticsData, year: number, user: CurrentUser): WeekLoad[] {
  const weekStartsOn = user.weekStartsOn;
  const yStart = startOfYear(year);
  const yEnd = endOfYear(year);
  const firstWeek = startOfWeek(yStart, weekStartsOn);
  const weeks: WeekLoad[] = [];
  for (let ws = firstWeek, i = 0; ws <= yEnd; ws = addDays(ws, 7), i++) {
    const we = addDays(ws, 6);
    weeks.push({
      index: i,
      label: `W${weekStartsOn === 1 ? isoWeek(ws) : i + 1}`,
      weekStart: ws,
      weekEnd: we,
      month: monthOf(ws < yStart ? yStart : ws),
      hours: 0,
      activeTasks: 0,
      deadlines: 0,
      ratio: 0,
      level: "LOW",
      levelLabel: "Low Workload",
      deadlineCluster: false,
    });
  }
  const base = dayNumber(firstWeek);
  const leaf = data.tasks.filter((t) => !t.hasChildren && t.status !== "CANCELLED");
  for (const t of leaf) {
    const s = dayNumber(t.startDate);
    const e = dayNumber(t.dueDate);
    // distribute estimated hours over working days in span
    if (t.estimatedHours && t.estimatedHours > 0) {
      const days: number[] = [];
      for (let n = s; n <= e; n++) {
        const wd = new Date(n * DAY_MS).getUTCDay();
        if (wd !== 0 && wd !== 6) days.push(n);
      }
      const spread = days.length ? days : Array.from({ length: e - s + 1 }, (_, k) => s + k);
      const per = t.estimatedHours / spread.length;
      for (const n of spread) {
        const wi = Math.floor((n - base) / 7);
        if (wi >= 0 && wi < weeks.length) weeks[wi]!.hours += per;
      }
    }
    const wiStart = Math.max(0, Math.floor((s - base) / 7));
    const wiEnd = Math.min(weeks.length - 1, Math.floor((e - base) / 7));
    for (let wi = wiStart; wi <= wiEnd; wi++) weeks[wi]!.activeTasks++;
    const wd = Math.floor((e - base) / 7);
    if (wd >= 0 && wd < weeks.length && !isDone(t.status)) weeks[wd]!.deadlines++;
  }
  for (const w of weeks) {
    w.hours = Math.round(w.hours * 10) / 10;
    const hoursRatio = w.hours / Math.max(1, user.weeklyCapacityHours);
    const countRatio = w.activeTasks / Math.max(1, user.maxActiveTasks);
    w.ratio = Math.round(Math.max(hoursRatio, countRatio) * 100) / 100;
    const lvl = workloadLevel(w.ratio);
    w.level = lvl.key;
    w.levelLabel = lvl.label;
    w.deadlineCluster = w.deadlines >= DEADLINE_CLUSTER_THRESHOLD;
  }
  return weeks;
}

export function monthlyWorkload(weeks: WeekLoad[]) {
  return MONTHS_SHORT.map((label, m) => {
    const ws = weeks.filter((w) => w.month === m);
    const hours = ws.reduce((s, w) => s + w.hours, 0);
    const maxRatio = ws.reduce((mx, w) => Math.max(mx, w.ratio), 0);
    const lvl = workloadLevel(maxRatio);
    return {
      month: m,
      label,
      hours: Math.round(hours),
      peakRatio: maxRatio,
      level: lvl.key,
      levelLabel: lvl.label,
      deadlines: ws.reduce((s, w) => s + w.deadlines, 0),
    };
  });
}

export function workloadByPriority(tasks: ATask[]) {
  return PRIORITIES.map((p) => {
    const ts = tasks.filter((t) => t.priority === p && t.status !== "CANCELLED");
    return {
      priority: p,
      open: ts.filter((t) => t.status !== "COMPLETED").length,
      completed: ts.filter((t) => t.status === "COMPLETED").length,
      hours: Math.round(ts.reduce((s, t) => s + (t.estimatedHours ?? 0), 0)),
    };
  });
}

export function projectDistribution(data: AnalyticsData) {
  return data.projects.map((p) => {
    const ts = data.tasks.filter((t) => t.projectId === p.id);
    return {
      id: p.id,
      name: p.name,
      code: p.code,
      color: p.color,
      tasks: ts.length,
      completed: ts.filter((t) => t.status === "COMPLETED").length,
      open: ts.filter((t) => !isDone(t.status)).length,
      estimated: Math.round(ts.filter((t) => !t.hasChildren).reduce((s, t) => s + (t.estimatedHours ?? 0), 0) * 10) / 10,
      actual: Math.round(ts.filter((t) => !t.hasChildren).reduce((s, t) => s + (t.actualHours ?? 0), 0) * 10) / 10,
      progress: p.progress,
      status: p.status,
    };
  });
}

export function productivityTrend(data: AnalyticsData, year: number, weekStartsOn: number) {
  const out: { label: string; weekStart: ISODate; completed: number; due: number; cumulativeRate: number }[] = [];
  const yStart = startOfYear(year);
  const yEnd = endOfYear(year);
  const relevant = data.tasks.filter((t) => t.status !== "CANCELLED" && yearOf(t.dueDate) === year);
  const totalRelevant = relevant.length;
  let cumulative = 0;
  for (let ws = startOfWeek(yStart, weekStartsOn); ws <= yEnd; ws = addDays(ws, 7)) {
    const we = addDays(ws, 6);
    const completed = data.tasks.filter((t) => t.completedOn && t.completedOn >= ws && t.completedOn <= we).length;
    const due = relevant.filter((t) => t.dueDate >= ws && t.dueDate <= we).length;
    cumulative += completed;
    out.push({
      label: `W${isoWeek(ws)}`,
      weekStart: ws,
      completed,
      due,
      cumulativeRate: pct(Math.min(cumulative, totalRelevant), totalRelevant),
    });
  }
  return out;
}

// ── Dashboard lists ─────────────────────────────────────────
export function dashboardLists(data: AnalyticsData) {
  const { today, tasks, projects, milestones } = data;
  const open = tasks.filter((t) => !isDone(t.status));
  const byPrio = (a: ATask, b: ATask) =>
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.dueDate.localeCompare(b.dueDate);

  const todayFocus = open
    .filter((t) => t.dueDate <= today || (t.startDate <= today && t.dueDate >= today && t.status === "IN_PROGRESS") || t.dueDate === today)
    .filter((t) => !t.hasChildren || t.dueDate <= today)
    .sort((a, b) => Number(b.dueDate < today) - Number(a.dueDate < today) || byPrio(a, b))
    .slice(0, 8);

  const upcomingDeadlines = open
    .filter((t) => t.dueDate >= today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
    .slice(0, 8);

  const priorityTasks = open
    .filter((t) => t.priority === "CRITICAL" || t.priority === "HIGH")
    .sort(byPrio)
    .slice(0, 8);

  const recentlyUpdated = [
    ...tasks.map((t) => ({ kind: "task" as const, id: t.id, name: t.name, sub: t.projectName, color: t.projectColor, updatedAt: t.updatedAt, status: t.status as string, progress: t.progress })),
    ...projects.map((p) => ({ kind: "project" as const, id: p.id, name: p.name, sub: p.code, color: p.color, updatedAt: p.updatedAt, status: p.status as string, progress: p.progress })),
  ]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 8);

  const upcomingMilestones = milestones
    .filter((m) => m.status === "PENDING" && m.targetDate >= today)
    .slice(0, 6);

  return { todayFocus, upcomingDeadlines, priorityTasks, recentlyUpdated, upcomingMilestones };
}

// ── Reports ─────────────────────────────────────────────────
export function projectReport(data: AnalyticsData) {
  const ps = data.projects;
  return {
    total: ps.length,
    completed: ps.filter((p) => p.status === "COMPLETED").length,
    ongoing: ps.filter((p) => p.status === "IN_PROGRESS").length,
    notStarted: ps.filter((p) => p.status === "NOT_STARTED").length,
    onHold: ps.filter((p) => p.status === "ON_HOLD").length,
    cancelled: ps.filter((p) => p.status === "CANCELLED").length,
    delayed: ps.filter((p) => p.delayed).length,
    delayedList: ps.filter((p) => p.delayed),
  };
}

export function taskReport(data: AnalyticsData) {
  const s = summarize(data);
  return {
    total: s.totalTasks,
    completed: s.completed,
    pending: s.pending + s.inProgress,
    inProgress: s.inProgress,
    overdue: s.overdue,
    completionRate: s.completionRate,
    overdueList: data.tasks
      .filter((t) => !isDone(t.status) && t.dueDate < data.today)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 50),
  };
}

export function yearEndReport(data: AnalyticsData, year: number) {
  const monthly = monthlyStats(data, year);
  const inYear = data.tasks.filter((t) => yearOf(t.dueDate) === year);
  const completedTasks = inYear.filter((t) => t.status === "COMPLETED").length;
  const relevant = inYear.filter((t) => t.status !== "CANCELLED").length;
  const byCompletion = monthly.some((m) => m.completedInMonth > 0) ? "completedInMonth" : "completed";
  const best = [...monthly].sort((a, b) => b[byCompletion] - a[byCompletion])[0];
  const unfinished = inYear
    .filter((t) => !isDone(t.status))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return {
    totalProjectsCompleted: data.projects.filter((p) => p.status === "COMPLETED").length,
    totalProjects: data.projects.length,
    totalTasksCompleted: completedTasks,
    totalTasks: relevant,
    overallCompletionRate: pct(completedTasks, relevant),
    mostProductiveMonth: best && best[byCompletion] > 0 ? { label: best.label, completed: best[byCompletion] } : null,
    projectAchievement: data.projects.map((p) => ({
      id: p.id, name: p.name, code: p.code, color: p.color, status: p.status, progress: p.progress,
      startDate: p.startDate, endDate: p.endDate, delayed: p.delayed,
    })),
    unfinishedCount: unfinished.length,
    unfinished: unfinished.slice(0, 30),
  };
}

export function workloadWarnings(weeks: WeekLoad[]) {
  return weeks
    .filter((w) => w.level === "OVERLOADED" || w.level === "HIGH" || w.deadlineCluster)
    .map((w) => ({
      ...w,
      message:
        w.level === "OVERLOADED"
          ? `Overloaded: ${w.hours}h planned, ${w.activeTasks} active tasks`
          : w.deadlineCluster
            ? `${w.deadlines} deadlines stacked in one week`
            : `High workload: ${w.hours}h planned, ${w.activeTasks} active tasks`,
    }));
}

export { fromDayNumber };
