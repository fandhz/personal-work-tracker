import Link from "next/link";
import { ChevronLeft, ChevronRight, Settings2, TriangleAlert } from "lucide-react";
import { requirePageUser } from "@/lib/session";
import {
  loadAnalyticsData,
  monthlyStats,
  monthlyWorkload,
  productivityTrend,
  projectDistribution,
  weeklyWorkload,
  workloadByPriority,
  workloadWarnings,
} from "@/lib/analytics";
import { PRIORITY_HEX, PRIORITY_LABEL, WORKLOAD_LEVELS } from "@/lib/constants";
import { formatDate } from "@/lib/dates";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarSeriesChart, ColoredBarChart, LineSeriesChart } from "@/components/charts/charts";
import { WorkloadStrip } from "@/components/dashboard/dashboard-lists";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Workload" };

const LEVEL = Object.fromEntries(WORKLOAD_LEVELS.map((l) => [l.key, l]));

export default async function WorkloadPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const y = Number(sp.year);
  const year = Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : user.timelineYear;
  const data = await loadAnalyticsData(user);
  const weeks = weeklyWorkload(data, year, user);
  const months = monthlyWorkload(weeks);
  const monthly = monthlyStats(data, year);
  const byPriority = workloadByPriority(data.tasks.filter((t) => t.dueDate.startsWith(String(year))));
  const dist = projectDistribution(data).filter((p) => p.tasks > 0);
  const trend = productivityTrend(data, year, user.weekStartsOn);
  const warnings = workloadWarnings(weeks);
  const upcomingWarnings = warnings.filter((w) => w.weekEnd >= data.today);
  const overloaded = weeks.filter((w) => w.level === "OVERLOADED").length;
  const high = weeks.filter((w) => w.level === "HIGH").length;
  const clusters = weeks.filter((w) => w.deadlineCluster).length;
  const totalHours = Math.round(weeks.reduce((s, w) => s + w.hours, 0));
  const est = dist.reduce((s, p) => s + p.estimated, 0);
  const act = dist.reduce((s, p) => s + p.actual, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Workload {year}</h1>
          <p className="text-sm text-muted-foreground">
            Capacity {user.weeklyCapacityHours}h/week · max {user.maxActiveTasks} active tasks ·{" "}
            <Link href="/settings" className="inline-flex items-center gap-1 hover:underline">
              <Settings2 className="h-3.5 w-3.5" /> change
            </Link>
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-lg border bg-card p-0.5">
          <Link href={`/workload?year=${year - 1}`} className="rounded p-1.5 hover:bg-accent" aria-label="Previous year">
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <span className="w-12 text-center text-sm font-semibold tabular-nums">{year}</span>
          <Link href={`/workload?year=${year + 1}`} className="rounded p-1.5 hover:bg-accent" aria-label="Next year">
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Tile label="Planned hours" value={`${totalHours}h`} sub={`${Math.round(totalHours / Math.max(1, weeks.length))}h avg / week`} />
        <Tile label="Overloaded weeks" value={overloaded} tone={overloaded ? "text-red-600 dark:text-red-400" : undefined} />
        <Tile label="High-load weeks" value={high} tone={high ? "text-amber-600 dark:text-amber-400" : undefined} />
        <Tile label="Deadline clusters" value={clusters} sub="≥5 deadlines in a week" tone={clusters ? "text-amber-600 dark:text-amber-400" : undefined} />
        <Tile label="Estimated vs actual" value={`${Math.round(act)} / ${Math.round(est)}h`} sub={est ? `${Math.round((act / est) * 100)}% of estimate used` : "no estimates"} />
      </div>

      {upcomingWarnings.length ? (
        <Card className="border-amber-300 dark:border-amber-900">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <TriangleAlert className="h-4 w-4 text-amber-500" /> Warnings
              </CardTitle>
              <CardDescription>Upcoming weeks that are overloaded, heavy, or have stacked deadlines</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 md:grid-cols-2">
              {upcomingWarnings.slice(0, 10).map((w) => (
                <li key={w.weekStart} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                  <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-semibold", LEVEL[w.level]!.className)}>{w.levelLabel}</span>
                  <span className="font-medium">{w.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatDate(w.weekStart, "short")} – {formatDate(w.weekEnd, "short")}
                  </span>
                  <span className="ml-auto text-right text-xs text-muted-foreground">{w.message}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Workload indicator by week</CardTitle>
            <CardDescription>Level = higher of planned hours ÷ capacity and active tasks ÷ max active tasks</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <WorkloadStrip weeks={weeks} />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Planned hours per week</CardTitle>
              <CardDescription>Estimated hours spread across working days; dashed line = capacity</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ColoredBarChart
              data={weeks.map((w) => ({ label: w.label, value: w.hours, color: LEVEL[w.level]!.color }))}
              unit="h"
              name="Planned"
              refLine={{ y: user.weeklyCapacityHours, label: `capacity ${user.weeklyCapacityHours}h` }}
              height={240}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Tasks per month</CardTitle>
              <CardDescription>By due date: completed, still open, and overdue</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarSeriesChart
              data={monthly.map((m) => ({ label: m.label, Completed: m.completed, Open: Math.max(0, m.pending - m.overdue), Overdue: m.overdue }))}
              xKey="label"
              stacked
              series={[
                { key: "Completed", label: "Completed", slot: 2 },
                { key: "Open", label: "Open", slot: 0 },
                { key: "Overdue", label: "Overdue", color: "#ef4444" },
              ]}
              height={240}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Active tasks per week</CardTitle>
              <CardDescription>Leaf tasks whose date range touches the week</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <LineSeriesChart
              data={weeks.map((w) => ({ label: w.label, active: w.activeTasks, deadlines: w.deadlines }))}
              xKey="label"
              series={[
                { key: "active", label: "Active tasks", slot: 0 },
                { key: "deadlines", label: "Open deadlines", slot: 1 },
              ]}
              refLine={{ y: user.maxActiveTasks, label: `max ${user.maxActiveTasks}` }}
              height={240}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Productivity trend</CardTitle>
              <CardDescription>Tasks completed vs. tasks due each week</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <LineSeriesChart
              data={trend}
              xKey="label"
              area
              series={[
                { key: "due", label: "Due", slot: 0 },
                { key: "completed", label: "Completed", slot: 2 },
              ]}
              height={240}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Workload by priority</CardTitle>
              <CardDescription>Open tasks due in {year}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ColoredBarChart data={byPriority.map((p) => ({ label: PRIORITY_LABEL[p.priority], value: p.open, color: PRIORITY_HEX[p.priority] }))} name="Open tasks" height={200} />
            <table className="mt-2 w-full text-xs">
              <tbody>
                {byPriority.map((p) => (
                  <tr key={p.priority} className="border-t">
                    <td className="py-1">{PRIORITY_LABEL[p.priority]}</td>
                    <td className="py-1 text-right tabular-nums text-muted-foreground">{p.open} open</td>
                    <td className="py-1 text-right tabular-nums text-muted-foreground">{p.completed} done</td>
                    <td className="py-1 text-right tabular-nums text-muted-foreground">{p.hours}h</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Distribution per project</CardTitle>
              <CardDescription>Open tasks, and estimated vs. actual hours (leaf tasks)</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-1.5 font-medium">Project</th>
                    <th className="py-1.5 text-right font-medium">Open</th>
                    <th className="py-1.5 text-right font-medium">Done</th>
                    <th className="w-[38%] py-1.5 pl-4 font-medium">Share of open work</th>
                    <th className="py-1.5 text-right font-medium">Est. h</th>
                    <th className="py-1.5 text-right font-medium">Actual h</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const maxOpen = Math.max(1, ...dist.map((d) => d.open));
                    return dist
                      .sort((a, b) => b.open - a.open)
                      .map((d) => (
                        <tr key={d.id} className="border-b last:border-0">
                          <td className="py-1.5">
                            <Link href={`/projects/${d.id}`} className="flex items-center gap-2 hover:underline">
                              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: d.color }} />
                              <span className="truncate">{d.name}</span>
                            </Link>
                          </td>
                          <td className="py-1.5 text-right tabular-nums">{d.open}</td>
                          <td className="py-1.5 text-right tabular-nums text-muted-foreground">{d.completed}</td>
                          <td className="py-1.5 pl-4">
                            <div className="h-2 rounded-full bg-muted">
                              <div className="h-full rounded-full" style={{ width: `${(d.open / maxOpen) * 100}%`, background: d.color }} />
                            </div>
                          </td>
                          <td className="py-1.5 text-right tabular-nums text-muted-foreground">{d.estimated}</td>
                          <td className={cn("py-1.5 text-right tabular-nums", d.actual > d.estimated && d.estimated > 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                            {d.actual}
                          </td>
                        </tr>
                      ));
                  })()}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Monthly overview</CardTitle>
            <CardDescription>Peak weekly level within each month</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">
            {months.map((m) => (
              <div key={m.month} className="rounded-lg border p-2.5">
                <p className="text-xs font-medium">{m.label}</p>
                <p className="text-lg font-semibold tabular-nums">{m.hours}h</p>
                <span className={cn("inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold", LEVEL[m.level]!.className)}>{m.levelLabel}</span>
                <p className="mt-1 text-[10px] text-muted-foreground">{m.deadlines} deadlines</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Tile({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: string; tone?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-xl font-semibold tabular-nums", tone)}>{value}</p>
      {sub ? <p className="text-[11px] text-muted-foreground">{sub}</p> : null}
    </div>
  );
}
