/**
 * Report datasets shared by CSV / XLSX export (server) — PDF is generated client-side
 * from the same report page data.
 */
import ExcelJS from "exceljs";
import type { CurrentUser } from "./session";
import {
  loadAnalyticsData,
  monthlyStats,
  projectReport,
  quarterlyStats,
  summarize,
  taskReport,
  weeklyWorkload,
  yearEndReport,
} from "./analytics";
import { MILESTONE_STATUS_LABEL, PRIORITY_LABEL, STATUS_LABEL } from "./constants";

export const DATASETS = ["projects", "tasks", "milestones", "monthly", "quarterly", "workload"] as const;
export type Dataset = (typeof DATASETS)[number];

export interface ReportColumn {
  key: string;
  label: string;
  width?: number;
}
export interface ReportTable {
  title: string;
  columns: ReportColumn[];
  rows: Record<string, string | number | null>[];
}

export async function buildReportTables(user: CurrentUser, year: number) {
  const data = await loadAnalyticsData(user);
  const projectNames = new Map(data.projects.map((p) => [p.id, p.name]));
  const taskNames = new Map(data.tasks.map((t) => [t.id, t.name]));

  const tables: Record<Dataset, ReportTable> = {
    projects: {
      title: "Projects",
      columns: [
        { key: "code", label: "Code", width: 14 },
        { key: "name", label: "Project", width: 36 },
        { key: "category", label: "Category", width: 20 },
        { key: "status", label: "Status", width: 14 },
        { key: "priority", label: "Priority", width: 10 },
        { key: "start", label: "Start", width: 12 },
        { key: "end", label: "End", width: 12 },
        { key: "progress", label: "Progress %", width: 11 },
        { key: "expected", label: "Expected %", width: 11 },
        { key: "delayed", label: "Delayed", width: 9 },
      ],
      rows: data.projects.map((p) => ({
        code: p.code,
        name: p.name,
        category: p.categoryName ?? "",
        status: STATUS_LABEL[p.status],
        priority: PRIORITY_LABEL[p.priority],
        start: p.startDate,
        end: p.endDate,
        progress: p.progress,
        expected: p.expectedProgress,
        delayed: p.delayed ? "Yes" : "No",
      })),
    },
    tasks: {
      title: "Tasks",
      columns: [
        { key: "project", label: "Project", width: 30 },
        { key: "task", label: "Task", width: 36 },
        { key: "parent", label: "Parent task", width: 26 },
        { key: "status", label: "Status", width: 13 },
        { key: "priority", label: "Priority", width: 10 },
        { key: "start", label: "Start", width: 12 },
        { key: "due", label: "Due", width: 12 },
        { key: "progress", label: "Progress %", width: 11 },
        { key: "est", label: "Est. hours", width: 10 },
        { key: "act", label: "Actual hours", width: 11 },
        { key: "overdue", label: "Overdue", width: 9 },
      ],
      rows: [...data.tasks]
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .map((t) => ({
          project: projectNames.get(t.projectId) ?? t.projectName,
          task: t.name,
          parent: t.parentId ? (taskNames.get(t.parentId) ?? "") : "",
          status: STATUS_LABEL[t.status],
          priority: PRIORITY_LABEL[t.priority],
          start: t.startDate,
          due: t.dueDate,
          progress: t.progress,
          est: t.estimatedHours,
          act: t.actualHours,
          overdue: t.status !== "COMPLETED" && t.status !== "CANCELLED" && t.dueDate < data.today ? "Yes" : "No",
        })),
    },
    milestones: {
      title: "Milestones",
      columns: [
        { key: "project", label: "Project", width: 32 },
        { key: "name", label: "Milestone", width: 32 },
        { key: "target", label: "Target date", width: 12 },
        { key: "status", label: "Status", width: 12 },
      ],
      rows: data.milestones.map((m) => ({
        project: m.projectName,
        name: m.name,
        target: m.targetDate,
        status: MILESTONE_STATUS_LABEL[m.status],
      })),
    },
    monthly: {
      title: `Monthly ${year}`,
      columns: [
        { key: "label", label: "Month", width: 8 },
        { key: "total", label: "Tasks due", width: 10 },
        { key: "completed", label: "Completed", width: 10 },
        { key: "pending", label: "Pending", width: 9 },
        { key: "overdue", label: "Overdue", width: 9 },
        { key: "rate", label: "Completion %", width: 12 },
        { key: "hours", label: "Est. hours", width: 10 },
        { key: "activeProjects", label: "Active projects", width: 14 },
        { key: "projectProgress", label: "Avg project progress %", width: 20 },
      ],
      rows: monthlyStats(data, year).map((m) => ({ ...m })),
    },
    quarterly: {
      title: `Quarterly ${year}`,
      columns: [
        { key: "quarter", label: "Quarter", width: 9 },
        { key: "tasks", label: "Tasks", width: 8 },
        { key: "completed", label: "Completed", width: 10 },
        { key: "overdue", label: "Overdue", width: 9 },
        { key: "rate", label: "Completion %", width: 12 },
        { key: "milestones", label: "Milestones", width: 10 },
        { key: "milestonesAchieved", label: "Achieved", width: 9 },
        { key: "projectsEnding", label: "Projects ending", width: 14 },
        { key: "estimatedHours", label: "Est. hours", width: 10 },
      ],
      rows: quarterlyStats(data, year).map((q) => ({ ...q })),
    },
    workload: {
      title: `Weekly workload ${year}`,
      columns: [
        { key: "label", label: "Week", width: 7 },
        { key: "weekStart", label: "Start", width: 12 },
        { key: "weekEnd", label: "End", width: 12 },
        { key: "hours", label: "Planned hours", width: 13 },
        { key: "activeTasks", label: "Active tasks", width: 12 },
        { key: "deadlines", label: "Deadlines", width: 10 },
        { key: "load", label: "Load %", width: 8 },
        { key: "levelLabel", label: "Level", width: 18 },
      ],
      rows: weeklyWorkload(data, year, user).map((w) => ({
        label: w.label,
        weekStart: w.weekStart,
        weekEnd: w.weekEnd,
        hours: w.hours,
        activeTasks: w.activeTasks,
        deadlines: w.deadlines,
        load: Math.round(w.ratio * 100),
        levelLabel: w.levelLabel,
      })),
    },
  };

  const s = summarize(data);
  const pr = projectReport(data);
  const tr = taskReport(data);
  const ye = yearEndReport(data, year);
  const summary: [string, string | number][] = [
    ["Report year", year],
    ["Generated", new Date().toISOString()],
    ["Total projects", pr.total],
    ["Completed projects", pr.completed],
    ["Ongoing projects", pr.ongoing],
    ["Delayed projects", pr.delayed],
    ["Total tasks", s.totalTasks],
    ["Completed tasks", tr.completed],
    ["Pending tasks", tr.pending],
    ["Overdue tasks", tr.overdue],
    ["Task completion rate %", tr.completionRate],
    ["Most productive month", ye.mostProductiveMonth ? `${ye.mostProductiveMonth.label} (${ye.mostProductiveMonth.completed})` : "—"],
    ["Unfinished tasks", ye.unfinishedCount],
  ];
  return { tables, summary };
}

function csvCell(v: unknown) {
  if (v === null || v === undefined) return "";
  const s = String(v);
  // guard against CSV formula injection in spreadsheet apps
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function tableToCsv(t: ReportTable) {
  const lines = [t.columns.map((c) => csvCell(c.label)).join(",")];
  for (const r of t.rows) lines.push(t.columns.map((c) => csvCell(r[c.key])).join(","));
  return "\uFEFF" + lines.join("\r\n");
}

export async function tablesToXlsx(
  tables: Record<Dataset, ReportTable>,
  summary: [string, string | number][],
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Personal Work Timeline Tracker";
  wb.created = new Date();

  const sum = wb.addWorksheet("Summary");
  sum.columns = [
    { header: "Metric", key: "k", width: 30 },
    { header: "Value", key: "v", width: 30 },
  ];
  summary.forEach(([k, v]) => sum.addRow({ k, v }));
  styleHeader(sum);

  for (const key of DATASETS) {
    const t = tables[key];
    const ws = wb.addWorksheet(t.title.slice(0, 31));
    ws.columns = t.columns.map((c) => ({ header: c.label, key: c.key, width: c.width ?? 14 }));
    t.rows.forEach((r) => ws.addRow(r));
    styleHeader(ws);
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: t.columns.length } };
  }
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf as ArrayBuffer);
}

function styleHeader(ws: ExcelJS.Worksheet) {
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } };
  header.alignment = { vertical: "middle" };
  ws.views = [{ state: "frozen", ySplit: 1 }];
}
