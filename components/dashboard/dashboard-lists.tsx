"use client";

import Link from "next/link";
import { CircleAlert, FolderKanban, Repeat } from "lucide-react";
import { useApp } from "../app-context";
import { ColorDot, PriorityFlag, StatusBadge } from "../badges";
import { ProgressBar, Tooltip } from "../ui/misc";
import { MILESTONE_HEX, STATUS_LABEL, WORKLOAD_LEVELS, type ProjectStatusValue, type TaskStatusValue } from "@/lib/constants";
import { formatDate, formatDateTime, formatRange, relativeDays } from "@/lib/dates";
import type { AMilestone, AProject, ATask, WeekLoad } from "@/lib/analytics";
import { cn } from "@/lib/utils";

export function TaskList({ tasks, empty, showProgress }: { tasks: ATask[]; empty: string; showProgress?: boolean }) {
  const { openTask, today } = useApp();
  if (!tasks.length) return <p className="py-6 text-center text-xs text-muted-foreground">{empty}</p>;
  return (
    <ul className="-mx-2 space-y-0.5">
      {tasks.map((t) => {
        const overdue = t.dueDate < today && t.status !== "COMPLETED" && t.status !== "CANCELLED";
        return (
          <li key={t.id}>
            <button type="button" onClick={() => openTask(t.id)} className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-accent">
              <PriorityFlag priority={t.priority} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{t.name}</span>
                <span className="flex items-center gap-1.5 truncate text-[11px] text-muted-foreground">
                  <ColorDot color={t.projectColor} className="h-1.5 w-1.5" /> {t.projectName}
                </span>
              </span>
              {showProgress ? <ProgressBar value={t.progress} className="hidden w-14 sm:flex" /> : null}
              <span className={cn("shrink-0 text-right text-[11px] tabular-nums", overdue ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                {overdue ? <CircleAlert className="mr-0.5 inline h-3 w-3" /> : null}
                {relativeDays(t.dueDate, today)}
                <span className="block text-[10px] opacity-70">{formatDate(t.dueDate, "short")}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function RecentList({
  items,
}: {
  items: { kind: "task" | "project"; id: string; name: string; sub: string; color: string; updatedAt: string; status: string; progress: number }[];
}) {
  const { openTask, user } = useApp();
  if (!items.length) return <p className="py-6 text-center text-xs text-muted-foreground">No activity yet.</p>;
  return (
    <ul className="-mx-2 space-y-0.5">
      {items.map((i) => {
        const inner = (
          <>
            {i.kind === "project" ? <FolderKanban className="h-4 w-4 shrink-0" style={{ color: i.color }} /> : <ColorDot color={i.color} className="mx-[3px]" />}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{i.name}</span>
              <span className="block truncate text-[11px] text-muted-foreground">
                {i.kind === "project" ? "Project" : i.sub} · {formatDateTime(i.updatedAt, user.timezone)}
              </span>
            </span>
            <StatusBadge status={i.status as TaskStatusValue | ProjectStatusValue} className="hidden sm:inline-flex" />
          </>
        );
        return (
          <li key={`${i.kind}-${i.id}`}>
            {i.kind === "project" ? (
              <Link href={`/projects/${i.id}`} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-accent">
                {inner}
              </Link>
            ) : (
              <button type="button" onClick={() => openTask(i.id)} className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-accent">
                {inner}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function MilestoneList({ milestones }: { milestones: AMilestone[] }) {
  const { today } = useApp();
  if (!milestones.length) return <p className="py-6 text-center text-xs text-muted-foreground">No upcoming milestones.</p>;
  return (
    <ul className="space-y-2.5">
      {milestones.map((m) => (
        <li key={m.id} className="flex items-center gap-3">
          <span className="h-2.5 w-2.5 shrink-0 rotate-45 rounded-[2px]" style={{ background: MILESTONE_HEX[m.status] }} />
          <Link href={`/milestones?focus=${m.id}`} className="min-w-0 flex-1 hover:underline">
            <span className="block truncate text-sm">{m.name}</span>
            <span className="block truncate text-[11px] text-muted-foreground">{m.projectName}</span>
          </Link>
          <span className="shrink-0 text-right text-[11px] text-muted-foreground">
            {formatDate(m.targetDate, "short")}
            <span className="block text-[10px] opacity-70">{relativeDays(m.targetDate, today)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ProjectProgressList({ projects }: { projects: AProject[] }) {
  if (!projects.length) return <p className="py-6 text-center text-xs text-muted-foreground">No projects yet.</p>;
  return (
    <ul className="space-y-3">
      {projects.map((p) => (
        <li key={p.id}>
          <Link href={`/projects/${p.id}`} className="group block">
            <div className="mb-1 flex items-center gap-2 text-sm">
              <ColorDot color={p.color} />
              <span className="min-w-0 flex-1 truncate group-hover:underline">{p.name}</span>
              {p.delayed ? (
                <span className="rounded bg-red-100 px-1.5 text-[10px] font-medium text-red-700 dark:bg-red-950 dark:text-red-300">Delayed</span>
              ) : null}
              <span className="text-xs tabular-nums text-muted-foreground">{p.progress}%</span>
            </div>
            <div className="relative h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full" style={{ width: `${p.progress}%`, background: p.color }} />
              <Tooltip content={`Expected by today: ${p.expectedProgress}%`}>
                <div className="absolute inset-y-0 w-0.5 bg-foreground/60" style={{ left: `${p.expectedProgress}%` }} />
              </Tooltip>
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {STATUS_LABEL[p.status]} · {formatRange(p.startDate, p.endDate)}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function WorkloadStrip({ weeks }: { weeks: WeekLoad[] }) {
  const lvl = Object.fromEntries(WORKLOAD_LEVELS.map((l) => [l.key, l]));
  return (
    <div>
      <div className="flex gap-[2px]">
        {weeks.map((w) => (
          <Tooltip
            key={w.weekStart}
            content={
              <span>
                <b>{w.label}</b> · {formatRange(w.weekStart, w.weekEnd)}
                <br />
                {w.levelLabel} · {w.hours}h · {w.activeTasks} active · {w.deadlines} deadlines
              </span>
            }
          >
            <div
              className="h-7 min-w-0 flex-1 rounded-[3px]"
              style={{ background: lvl[w.level]!.color, opacity: w.activeTasks === 0 ? 0.25 : 0.85 }}
              aria-label={`${w.label}: ${w.levelLabel}`}
            />
          </Tooltip>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-muted-foreground">
        {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m) => (
          <span key={m}>{m}</span>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        {WORKLOAD_LEVELS.map((l) => (
          <span key={l.key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: l.color }} /> {l.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function RecurringIcon() {
  return <Repeat className="h-3 w-3" />;
}
