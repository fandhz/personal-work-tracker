"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, Printer } from "lucide-react";
import { Button } from "../ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/misc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { BarSeriesChart, Donut, LineSeriesChart } from "../charts/charts";
import { ColorDot, StatusBadge } from "../badges";
import { STATUS_HEX, STATUS_LABEL, type TaskStatusValue } from "@/lib/constants";
import { formatDate, formatRange } from "@/lib/dates";
import type { AProject, ATask } from "@/lib/analytics";
import type { Dataset, ReportTable } from "@/lib/report-export";
import { cn } from "@/lib/utils";

type Summary = {
  totalProjects: number;
  activeProjects: number;
  totalTasks: number;
  completed: number;
  inProgress: number;
  pending: number;
  overdue: number;
  upcoming: number;
  completionRate: number;
  avgProjectProgress: number;
};

type MonthRow = {
  month: number;
  label: string;
  total: number;
  completed: number;
  completedInMonth: number;
  pending: number;
  overdue: number;
  hours: number;
  rate: number;
  activeProjects: number;
  projectProgress: number;
};

type QuarterRow = {
  quarter: string;
  tasks: number;
  completed: number;
  overdue: number;
  rate: number;
  milestones: number;
  milestonesAchieved: number;
  projectsEnding: number;
  projectsCompleted: number;
  estimatedHours: number;
};

export interface ReportsViewProps {
  year: number;
  initialTab?: string;
  today: string;
  userName: string;
  summary: Summary;
  projects: { total: number; completed: number; ongoing: number; notStarted: number; onHold: number; cancelled: number; delayed: number; delayedList: AProject[] };
  tasks: { total: number; completed: number; pending: number; inProgress: number; overdue: number; completionRate: number; overdueList: ATask[] };
  statusDist: { status: TaskStatusValue; count: number }[];
  monthly: MonthRow[];
  quarterly: QuarterRow[];
  yearEnd: {
    totalProjectsCompleted: number;
    totalProjects: number;
    totalTasksCompleted: number;
    totalTasks: number;
    overallCompletionRate: number;
    mostProductiveMonth: { label: string; completed: number } | null;
    projectAchievement: { id: string; name: string; code: string; color: string; status: AProject["status"]; progress: number; startDate: string; endDate: string; delayed: boolean }[];
    unfinishedCount: number;
    unfinished: ATask[];
  };
  tables: Record<Dataset, ReportTable>;
  summaryRows: [string, string | number][];
}

const TABS = ["overview", "projects", "tasks", "monthly", "quarterly", "year-end"] as const;
const DATASET_LABEL: Record<Dataset, string> = {
  projects: "Projects",
  tasks: "Tasks",
  milestones: "Milestones",
  monthly: "Monthly summary",
  quarterly: "Quarterly summary",
  workload: "Weekly workload",
};

export function ReportsView(props: ReportsViewProps) {
  const { year, summary: s, projects: pr, tasks: tr, monthly, quarterly, yearEnd: ye, tables, summaryRows } = props;
  const router = useRouter();
  const [tab, setTab] = React.useState<string>(props.initialTab && (TABS as readonly string[]).includes(props.initialTab) ? props.initialTab : "overview");
  const [busy, setBusy] = React.useState(false);

  async function exportPdf(scope: "full" | Dataset) {
    setBusy(true);
    try {
      const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
      const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
      const pageW = doc.internal.pageSize.getWidth();
      doc.setFontSize(16);
      doc.text(`Work Report ${year}${scope === "full" ? "" : ` — ${DATASET_LABEL[scope]}`}`, 40, 44);
      doc.setFontSize(9);
      doc.setTextColor(110);
      doc.text(`${props.userName} · generated ${new Date().toLocaleString()}`, 40, 60);
      doc.setTextColor(0);
      let y = 76;
      if (scope === "full") {
        autoTable(doc, {
          startY: y,
          head: [["Metric", "Value"]],
          body: summaryRows.map(([k, v]) => [k, String(v)]),
          theme: "grid",
          styles: { fontSize: 9, cellPadding: 4 },
          headStyles: { fillColor: [37, 99, 235] },
          tableWidth: 360,
        });
      }
      const sets: Dataset[] = scope === "full" ? ["projects", "quarterly", "monthly", "milestones", "tasks"] : [scope];
      for (const key of sets) {
        const t = tables[key];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const last = (doc as any).lastAutoTable;
        y = last ? last.finalY + 26 : y;
        if (y > doc.internal.pageSize.getHeight() - 80) {
          doc.addPage();
          y = 44;
        }
        doc.setFontSize(12);
        doc.text(t.title, 40, y);
        autoTable(doc, {
          startY: y + 8,
          head: [t.columns.map((c) => c.label)],
          body: t.rows.map((r) => t.columns.map((c) => (r[c.key] ?? "") as string | number)),
          theme: "striped",
          styles: { fontSize: 7.5, cellPadding: 3, overflow: "linebreak" },
          headStyles: { fillColor: [37, 99, 235], fontSize: 8 },
          margin: { left: 40, right: 40 },
          tableWidth: pageW - 80,
        });
      }
      const pages = doc.getNumberOfPages();
      for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(140);
        doc.text(`Page ${i} / ${pages}`, pageW - 80, doc.internal.pageSize.getHeight() - 20);
      }
      doc.save(`work-report-${scope}-${year}.pdf`);
      toast.success("PDF exported");
    } catch (e) {
      toast.error(`PDF export failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Reports & Analytics</h1>
          <p className="text-sm text-muted-foreground">Project, task, monthly, quarterly and year-end reports for {year}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border bg-card p-0.5">
            <Button size="icon-sm" variant="ghost" onClick={() => router.push(`/reports?year=${year - 1}&tab=${tab}`)} aria-label="Previous year">
              <ChevronLeft />
            </Button>
            <span className="w-12 text-center text-sm font-semibold tabular-nums">{year}</span>
            <Button size="icon-sm" variant="ghost" onClick={() => router.push(`/reports?year=${year + 1}&tab=${tab}`)} aria-label="Next year">
              <ChevronRight />
            </Button>
          </div>
          <Button variant="outline" asChild>
            <a href={`/api/reports/export?format=xlsx&year=${year}`} download>
              <FileSpreadsheet /> Excel (XLSX)
            </a>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                <Download /> CSV
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Download CSV</DropdownMenuLabel>
              {(Object.keys(DATASET_LABEL) as Dataset[]).map((d) => (
                <DropdownMenuItem key={d} asChild>
                  <a href={`/api/reports/export?format=csv&dataset=${d}&year=${year}`} download>
                    {DATASET_LABEL[d]}
                  </a>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button disabled={busy}>
                <FileText /> {busy ? "Generating…" : "PDF"}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => exportPdf("full")}>Full report</DropdownMenuItem>
              <DropdownMenuSeparator />
              {(Object.keys(DATASET_LABEL) as Dataset[]).map((d) => (
                <DropdownMenuItem key={d} onSelect={() => exportPdf(d)}>
                  {DATASET_LABEL[d]}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => window.print()}>
                <Printer /> Print this page
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap print:hidden">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="projects">Project report</TabsTrigger>
          <TabsTrigger value="tasks">Task report</TabsTrigger>
          <TabsTrigger value="monthly">Monthly</TabsTrigger>
          <TabsTrigger value="quarterly">Quarterly</TabsTrigger>
          <TabsTrigger value="year-end">Year-end {year}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi label="Projects" value={s.totalProjects} sub={`${pr.completed} completed · ${pr.delayed} delayed`} />
            <Kpi label="Tasks" value={s.totalTasks} sub={`${s.completed} completed · ${s.overdue} overdue`} />
            <Kpi label="Completion rate" value={`${s.completionRate}%`} sub="of non-cancelled tasks" />
            <Kpi label="Avg project progress" value={`${s.avgProjectProgress}%`} />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <div>
                  <CardTitle>Monthly completion</CardTitle>
                  <CardDescription>Tasks due per month and how many were completed</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <BarSeriesChart
                  data={monthly}
                  xKey="label"
                  series={[
                    { key: "total", label: "Due", slot: 0 },
                    { key: "completed", label: "Completed", slot: 2 },
                  ]}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Tasks by status</CardTitle>
              </CardHeader>
              <CardContent>
                <Donut
                  data={props.statusDist.map((d) => ({ label: STATUS_LABEL[d.status], value: d.count, color: STATUS_HEX[d.status] }))}
                  centerValue={`${s.completionRate}%`}
                  centerLabel="complete"
                  height={150}
                />
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Completion rate trend</CardTitle>
                <CardDescription>Share of each month&apos;s due tasks that are completed</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <LineSeriesChart data={monthly} xKey="label" unit="%" series={[{ key: "rate", label: "Completion rate", slot: 0 }]} height={200} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="projects" className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
            <Kpi label="Total" value={pr.total} />
            <Kpi label="Completed" value={pr.completed} />
            <Kpi label="Ongoing" value={pr.ongoing} />
            <Kpi label="Not started" value={pr.notStarted} />
            <Kpi label="On hold" value={pr.onHold} />
            <Kpi label="Delayed" value={pr.delayed} tone={pr.delayed ? "text-red-600 dark:text-red-400" : undefined} />
          </div>
          <DataTable table={tables.projects} />
          {pr.delayedList.length ? (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Delayed projects</CardTitle>
                  <CardDescription>Past end date, or ≥25 points behind the expected progress for today</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {pr.delayedList.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 text-sm">
                      <ColorDot color={p.color} />
                      <Link href={`/projects/${p.id}`} className="flex-1 truncate hover:underline">
                        {p.name}
                      </Link>
                      <span className="text-xs text-muted-foreground">
                        {p.progress}% actual vs {p.expectedProgress}% expected · ends {formatDate(p.endDate)}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        <TabsContent value="tasks" className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Kpi label="Total" value={tr.total} />
            <Kpi label="Completed" value={tr.completed} />
            <Kpi label="Pending / in progress" value={tr.pending} />
            <Kpi label="Overdue" value={tr.overdue} tone={tr.overdue ? "text-red-600 dark:text-red-400" : undefined} />
            <Kpi label="Completion rate" value={`${tr.completionRate}%`} />
          </div>
          {tr.overdueList.length ? (
            <Card>
              <CardHeader>
                <CardTitle>Overdue tasks</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {tr.overdueList.map((t) => (
                    <li key={t.id} className="flex items-center gap-2 py-1.5 text-sm">
                      <ColorDot color={t.projectColor} />
                      <span className="min-w-0 flex-1 truncate">{t.name}</span>
                      <span className="hidden truncate text-xs text-muted-foreground md:block">{t.projectName}</span>
                      <span className="text-xs text-red-600 dark:text-red-400">due {formatDate(t.dueDate)}</span>
                      <StatusBadge status={t.status} />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
          <DataTable table={tables.tasks} maxRows={300} />
        </TabsContent>

        <TabsContent value="monthly" className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Monthly report {year}</CardTitle>
                <CardDescription>Due, completed, pending and overdue tasks; active projects and average progress</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <BarSeriesChart
                data={monthly.map((m) => ({ label: m.label, Completed: m.completed, Pending: Math.max(0, m.pending - m.overdue), Overdue: m.overdue }))}
                xKey="label"
                stacked
                series={[
                  { key: "Completed", label: "Completed", slot: 2 },
                  { key: "Pending", label: "Pending", slot: 0 },
                  { key: "Overdue", label: "Overdue", color: "#ef4444" },
                ]}
              />
            </CardContent>
          </Card>
          <DataTable table={tables.monthly} />
        </TabsContent>

        <TabsContent value="quarterly" className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            {quarterly.map((q) => (
              <Card key={q.quarter}>
                <CardHeader>
                  <CardTitle>
                    {q.quarter} {year}
                  </CardTitle>
                  <span className="text-lg font-semibold tabular-nums">{q.rate}%</span>
                </CardHeader>
                <CardContent>
                  <dl className="space-y-1 text-xs">
                    <Line label="Tasks completed" value={`${q.completed} / ${q.tasks}`} />
                    <Line label="Overdue" value={q.overdue} />
                    <Line label="Milestones achieved" value={`${q.milestonesAchieved} / ${q.milestones}`} />
                    <Line label="Projects ending" value={`${q.projectsCompleted} / ${q.projectsEnding} done`} />
                    <Line label="Estimated effort" value={`${q.estimatedHours}h`} />
                  </dl>
                </CardContent>
              </Card>
            ))}
          </div>
          <DataTable table={tables.quarterly} />
        </TabsContent>

        <TabsContent value="year-end" className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi label="Projects completed" value={`${ye.totalProjectsCompleted} / ${ye.totalProjects}`} />
            <Kpi label="Tasks completed" value={`${ye.totalTasksCompleted} / ${ye.totalTasks}`} sub={`due in ${year}`} />
            <Kpi label="Overall completion" value={`${ye.overallCompletionRate}%`} />
            <Kpi label="Most productive month" value={ye.mostProductiveMonth?.label ?? "—"} sub={ye.mostProductiveMonth ? `${ye.mostProductiveMonth.completed} tasks completed` : undefined} />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Project achievement</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                {ye.projectAchievement.map((p) => (
                  <li key={p.id}>
                    <div className="mb-1 flex items-center gap-2 text-sm">
                      <ColorDot color={p.color} />
                      <Link href={`/projects/${p.id}`} className="min-w-0 flex-1 truncate hover:underline">
                        {p.name}
                      </Link>
                      {p.delayed ? <span className="text-[10px] font-medium text-red-600 dark:text-red-400">DELAYED</span> : null}
                      <StatusBadge status={p.status} />
                      <span className="w-10 text-right text-xs tabular-nums">{p.progress}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted">
                      <div className="h-full rounded-full" style={{ width: `${p.progress}%`, background: p.color }} />
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{formatRange(p.startDate, p.endDate)}</p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Unfinished work ({ye.unfinishedCount})</CardTitle>
                <CardDescription>Open tasks due in {year} — candidates to carry over</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {ye.unfinished.length ? (
                <ul className="divide-y">
                  {ye.unfinished.map((t) => (
                    <li key={t.id} className={cn("flex items-center gap-2 py-1.5 text-sm")}>
                      <ColorDot color={t.projectColor} />
                      <span className="min-w-0 flex-1 truncate">{t.name}</span>
                      <span className="hidden truncate text-xs text-muted-foreground md:block">{t.projectName}</span>
                      <span className="text-xs text-muted-foreground">due {formatDate(t.dueDate)}</span>
                      <span className="w-10 text-right text-xs tabular-nums">{t.progress}%</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Everything due in {year} is done. 🎉</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Kpi({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: string; tone?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-xl font-semibold tabular-nums", tone)}>{value}</p>
      {sub ? <p className="text-[11px] text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

function Line({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function DataTable({ table, maxRows = 500 }: { table: ReportTable; maxRows?: number }) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{table.title}</CardTitle>
          <CardDescription>{table.rows.length} rows</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <div className="max-h-[480px] overflow-auto rounded-md border scrollbar-thin">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-muted">
              <tr>
                {table.columns.map((c) => (
                  <th key={c.key} className="whitespace-nowrap px-2 py-1.5 text-left font-medium">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.slice(0, maxRows).map((r, i) => (
                <tr key={i} className="border-t">
                  {table.columns.map((c) => (
                    <td key={c.key} className="max-w-[280px] truncate px-2 py-1" title={String(r[c.key] ?? "")}>
                      {r[c.key] ?? ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {table.rows.length > maxRows ? <p className="mt-1 text-xs text-muted-foreground">Showing first {maxRows}; export for the full list.</p> : null}
      </CardContent>
    </Card>
  );
}
