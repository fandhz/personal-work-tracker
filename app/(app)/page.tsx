import Link from "next/link";
import {
  AlarmClock,
  CheckCircle2,
  CircleDashed,
  CircleDot,
  FolderKanban,
  Gauge,
  ListChecks,
  TimerOff,
  TriangleAlert,
} from "lucide-react";
import { requirePageUser } from "@/lib/session";
import {
  dashboardLists,
  loadAnalyticsData,
  monthlyStats,
  projectStatusDistribution,
  quarterlyStats,
  statusDistribution,
  summarize,
  weeklyWorkload,
  workloadWarnings,
} from "@/lib/analytics";
import { STATUS_HEX, STATUS_LABEL } from "@/lib/constants";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarSeriesChart, Donut } from "@/components/charts/charts";
import { MilestoneList, ProjectProgressList, RecentList, TaskList, WorkloadStrip } from "@/components/dashboard/dashboard-lists";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requirePageUser();
  const year = user.timelineYear;
  const data = await loadAnalyticsData(user);
  const s = summarize(data);
  const lists = dashboardLists(data);
  const monthly = monthlyStats(data, year);
  const quarterly = quarterlyStats(data, year);
  const weeks = weeklyWorkload(data, year, user);
  const warnings = workloadWarnings(weeks).filter((w) => w.weekEnd >= data.today && (w.level === "OVERLOADED" || w.deadlineCluster)).slice(0, 3);

  const cards = [
    { label: "Total Projects", value: s.totalProjects, sub: `${s.activeProjects} in progress`, icon: FolderKanban, href: "/projects" },
    { label: "Total Tasks", value: s.totalTasks, sub: "incl. subtasks", icon: ListChecks, href: "/tasks" },
    { label: "Completed", value: s.completed, sub: "tasks done", icon: CheckCircle2, href: "/tasks?status=COMPLETED", tone: "text-emerald-600 dark:text-emerald-400" },
    { label: "In Progress", value: s.inProgress, sub: "tasks active", icon: CircleDot, href: "/tasks?status=IN_PROGRESS", tone: "text-blue-600 dark:text-blue-400" },
    { label: "Pending", value: s.pending, sub: "not started / waiting / on hold", icon: CircleDashed, href: "/tasks?status=PENDING" },
    { label: "Overdue", value: s.overdue, sub: "past due date", icon: TimerOff, href: "/tasks?due=overdue", tone: s.overdue ? "text-red-600 dark:text-red-400" : undefined },
    { label: "Upcoming Deadlines", value: s.upcoming, sub: "next 14 days", icon: AlarmClock, href: "/tasks?due=14d" },
    { label: "Completion Rate", value: `${s.completionRate}%`, sub: `avg project progress ${s.avgProjectProgress}%`, icon: Gauge, href: "/reports" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Good to see you, {user.name}</h1>
          <p className="text-sm text-muted-foreground">
            {formatDate(data.today, "long")} · Overview of your {year} work
          </p>
        </div>
      </div>

      {warnings.length ? (
        <div className="flex flex-col gap-1 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
          {warnings.map((w) => (
            <p key={w.weekStart} className="flex items-center gap-2">
              <TriangleAlert className="h-4 w-4 shrink-0" />
              <span>
                <b>{w.label}</b> ({formatDate(w.weekStart, "short")} – {formatDate(w.weekEnd, "short")}): {w.message}
              </span>
              <Link href="/workload" className="ml-auto text-xs underline">
                Workload
              </Link>
            </p>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="group rounded-xl border bg-card p-4 transition hover:border-primary/40 hover:shadow-sm">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              {c.label}
              <c.icon className="h-4 w-4" />
            </div>
            <p className={cn("mt-1.5 text-2xl font-semibold tabular-nums", c.tone)}>{c.value}</p>
            <p className="truncate text-[11px] text-muted-foreground">{c.sub}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Today&apos;s Focus</CardTitle>
              <CardDescription>Due today, overdue, or in progress now</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <TaskList tasks={lists.todayFocus} empty="Nothing due today — plan ahead on the timeline." showProgress />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Upcoming Deadlines</CardTitle>
              <CardDescription>Nearest open deadlines</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <TaskList tasks={lists.upcomingDeadlines} empty="No upcoming deadlines." />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Priority Tasks</CardTitle>
              <CardDescription>Critical & high priority, open</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <TaskList tasks={lists.priorityTasks} empty="No high-priority work open." />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Monthly Productivity Overview</CardTitle>
              <CardDescription>Tasks due per month vs. completed ({year})</CardDescription>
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
            <div>
              <CardTitle>Task Completion Statistics</CardTitle>
              <CardDescription>All tasks by status</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <Donut
              data={statusDistribution(data.tasks).map((d) => ({ label: STATUS_LABEL[d.status], value: d.count, color: STATUS_HEX[d.status] }))}
              centerValue={`${s.completionRate}%`}
              centerLabel="complete"
              height={150}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Overall Project Progress</CardTitle>
              <CardDescription>Actual progress; the marker shows where you should be by today</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ProjectProgressList projects={data.projects} />
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Project Status Distribution</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <Donut
                data={projectStatusDistribution(data.projects).map((d) => ({ label: STATUS_LABEL[d.status], value: d.count, color: STATUS_HEX[d.status] }))}
                centerLabel="projects"
                height={120}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Upcoming Milestones</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <MilestoneList milestones={lists.upcomingMilestones} />
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Workload Distribution</CardTitle>
              <CardDescription>Each block is one week of {year} — hover for details</CardDescription>
            </div>
            <Link href="/workload" className="text-xs text-primary hover:underline">
              Details
            </Link>
          </CardHeader>
          <CardContent>
            <WorkloadStrip weeks={weeks} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Quarterly Performance</CardTitle>
              <CardDescription>Completion rate of tasks due per quarter</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2">
              {quarterly.map((q) => (
                <div key={q.quarter} className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">{q.quarter}</p>
                  <p className="text-lg font-semibold tabular-nums">{q.rate}%</p>
                  <p className="text-[11px] text-muted-foreground">
                    {q.completed}/{q.tasks} tasks · {q.milestonesAchieved}/{q.milestones} ◆
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Recently Updated</CardTitle>
            <CardDescription>Latest changes across projects and tasks</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <RecentList items={lists.recentlyUpdated} />
        </CardContent>
      </Card>
    </div>
  );
}
