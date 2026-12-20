"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckSquare, CircleAlert, ListChecks, ListTree, Plus, Repeat, Search, X } from "lucide-react";
import { useApp } from "@/components/app-context";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { ProgressBar, Segmented } from "@/components/ui/misc";
import { ColorDot, PriorityBadge, SampleBadge, TagChip } from "@/components/badges";
import { api, errorMessage } from "@/lib/client-api";
import {
  PRIORITIES,
  PRIORITY_LABEL,
  PRIORITY_RANK,
  STATUS_LABEL,
  TASK_STATUSES,
  type TaskStatusValue,
} from "@/lib/constants";
import { MONTHS_SHORT, addDays, formatDate, formatRange, monthOf, quarterOf, relativeDays, yearOf } from "@/lib/dates";
import type { TaskDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface TaskFilters {
  q: string;
  projectId: string;
  categoryId: string;
  status: string;
  priority: string;
  tagId: string;
  year: string;
  quarter: string;
  month: string;
  due: string;
  completion: string;
  level: string;
}

const EMPTY: TaskFilters = {
  q: "",
  projectId: "",
  categoryId: "",
  status: "",
  priority: "",
  tagId: "",
  year: "",
  quarter: "",
  month: "",
  due: "",
  completion: "",
  level: "all",
};

type SortKey = "due" | "priority" | "progress" | "created" | "project" | "name" | "updated";
type GroupKey = "none" | "project" | "status" | "priority" | "month";

const isDone = (s: TaskStatusValue) => s === "COMPLETED" || s === "CANCELLED";

export function TasksView({ tasks, initial }: { tasks: TaskDTO[]; initial: Partial<TaskFilters> }) {
  const router = useRouter();
  const { openTask, newTask, today, projects, categories, tags } = useApp();
  const [f, setF] = React.useState<TaskFilters>({ ...EMPTY, ...Object.fromEntries(Object.entries(initial).filter(([, v]) => v)) });
  const [sort, setSort] = React.useState<SortKey>("due");
  const [group, setGroup] = React.useState<GroupKey>("none");
  const set = (k: keyof TaskFilters, v: string) => setF((s) => ({ ...s, [k]: v }));

  const years = React.useMemo(() => [...new Set(tasks.map((t) => yearOf(t.dueDate)))].sort(), [tasks]);

  const filtered = React.useMemo(() => {
    const q = f.q.trim().toLowerCase();
    const out = tasks.filter((t) => {
      if (q && !`${t.name} ${t.description ?? ""} ${t.projectName} ${t.tags.map((g) => g.name).join(" ")}`.toLowerCase().includes(q)) return false;
      if (f.projectId && t.projectId !== f.projectId) return false;
      if (f.categoryId && (f.categoryId === "none" ? t.categoryId : t.categoryId !== f.categoryId)) return false;
      if (f.status) {
        if (f.status === "OPEN") {
          if (isDone(t.status)) return false;
        } else if (f.status === "PENDING") {
          if (!["NOT_STARTED", "WAITING", "ON_HOLD"].includes(t.status)) return false;
        } else if (t.status !== f.status) return false;
      }
      if (f.priority && t.priority !== f.priority) return false;
      if (f.tagId && !t.tags.some((g) => g.id === f.tagId)) return false;
      if (f.year && yearOf(t.dueDate) !== Number(f.year)) return false;
      if (f.quarter && quarterOf(t.dueDate) !== Number(f.quarter)) return false;
      if (f.month && monthOf(t.dueDate) !== Number(f.month)) return false;
      if (f.completion === "open" && isDone(t.status)) return false;
      if (f.completion === "done" && t.status !== "COMPLETED") return false;
      if (f.completion === "partial" && (t.progress === 0 || t.progress === 100)) return false;
      if (f.completion === "zero" && t.progress !== 0) return false;
      if (f.level === "top" && t.parentId) return false;
      if (f.level === "sub" && !t.parentId) return false;
      if (f.due) {
        const open = !isDone(t.status);
        if (f.due === "overdue" && !(open && t.dueDate < today)) return false;
        if (f.due === "today" && t.dueDate !== today) return false;
        if (f.due.endsWith("d")) {
          const n = Number(f.due.slice(0, -1));
          if (!(open && t.dueDate >= today && t.dueDate <= addDays(today, n))) return false;
        }
        if (f.due === "later" && !(t.dueDate > addDays(today, 30))) return false;
      }
      return true;
    });
    const cmp: Record<SortKey, (a: TaskDTO, b: TaskDTO) => number> = {
      due: (a, b) => a.dueDate.localeCompare(b.dueDate),
      priority: (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.dueDate.localeCompare(b.dueDate),
      progress: (a, b) => b.progress - a.progress,
      created: (a, b) => b.createdAt.localeCompare(a.createdAt),
      updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
      project: (a, b) => a.projectName.localeCompare(b.projectName) || a.dueDate.localeCompare(b.dueDate),
      name: (a, b) => a.name.localeCompare(b.name),
    };
    return out.sort((a, b) => cmp[sort](a, b));
  }, [tasks, f, sort, today]);

  const groups = React.useMemo(() => {
    if (group === "none") return [{ key: "all", label: "", items: filtered }];
    const m = new Map<string, { key: string; label: string; items: TaskDTO[]; order: number | string }>();
    for (const t of filtered) {
      let key: string, label: string, order: number | string;
      if (group === "project") [key, label, order] = [t.projectId, t.projectName, t.projectName];
      else if (group === "status") [key, label, order] = [t.status, STATUS_LABEL[t.status], TASK_STATUSES.indexOf(t.status)];
      else if (group === "priority") [key, label, order] = [t.priority, PRIORITY_LABEL[t.priority], PRIORITY_RANK[t.priority]];
      else {
        key = t.dueDate.slice(0, 7);
        label = `${MONTHS_SHORT[monthOf(t.dueDate)]} ${yearOf(t.dueDate)}`;
        order = key;
      }
      if (!m.has(key)) m.set(key, { key, label, items: [], order });
      m.get(key)!.items.push(t);
    }
    return [...m.values()].sort((a, b) => (typeof a.order === "number" ? (a.order as number) - (b.order as number) : String(a.order).localeCompare(String(b.order))));
  }, [filtered, group]);

  async function setStatus(t: TaskDTO, status: TaskStatusValue) {
    try {
      const res = await api<{ nextOccurrenceId?: string | null }>(`/api/tasks/${t.id}`, { method: "PATCH", body: { status } });
      toast.success(`“${t.name}” → ${STATUS_LABEL[status]}`, res.nextOccurrenceId ? { description: "Next recurring occurrence created." } : undefined);
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const activeFilters = (Object.keys(EMPTY) as (keyof TaskFilters)[]).filter((k) => f[k] !== EMPTY[k]).length;
  const open = tasks.filter((t) => !isDone(t.status)).length;
  const overdue = tasks.filter((t) => !isDone(t.status) && t.dueDate < today).length;

  return (
    <div>
      <PageHeader
        title="Tasks"
        description={
          <>
            {tasks.length} tasks & subtasks · {open} open ·{" "}
            <button type="button" className={cn("hover:underline", overdue && "text-red-600 dark:text-red-400")} onClick={() => setF({ ...EMPTY, due: "overdue" })}>
              {overdue} overdue
            </button>
          </>
        }
        actions={
          <Button onClick={() => newTask({ projectId: f.projectId || undefined, openAfterCreate: true })} disabled={projects.length === 0}>
            <Plus /> New task
          </Button>
        }
      />

      <div className="mb-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="Search tasks, tags…" className="pl-8" aria-label="Search tasks" />
          </div>
          <NativeSelect value={f.projectId} onChange={(e) => set("projectId", e.target.value)} className="w-auto max-w-48" aria-label="Project">
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={f.categoryId} onChange={(e) => set("categoryId", e.target.value)} className="w-auto" aria-label="Category">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={f.status} onChange={(e) => set("status", e.target.value)} className="w-auto" aria-label="Status">
            <option value="">All statuses</option>
            <option value="OPEN">Open (not done)</option>
            <option value="PENDING">Pending (not started / waiting / on hold)</option>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={f.priority} onChange={(e) => set("priority", e.target.value)} className="w-auto" aria-label="Priority">
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={f.due} onChange={(e) => set("due", e.target.value)} className="w-auto" aria-label="Deadline">
            <option value="">Any deadline</option>
            <option value="overdue">Overdue</option>
            <option value="today">Due today</option>
            <option value="7d">Next 7 days</option>
            <option value="14d">Next 14 days</option>
            <option value="30d">Next 30 days</option>
            <option value="later">Later than 30 days</option>
          </NativeSelect>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect value={f.year} onChange={(e) => set("year", e.target.value)} className="w-auto" aria-label="Year">
            <option value="">Any year</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={f.quarter} onChange={(e) => set("quarter", e.target.value)} className="w-auto" aria-label="Quarter">
            <option value="">Any quarter</option>
            {[1, 2, 3, 4].map((q) => (
              <option key={q} value={q}>
                Q{q}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={f.month} onChange={(e) => set("month", e.target.value)} className="w-auto" aria-label="Month">
            <option value="">Any month</option>
            {MONTHS_SHORT.map((m, i) => (
              <option key={m} value={i}>
                {m}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={f.completion} onChange={(e) => set("completion", e.target.value)} className="w-auto" aria-label="Completion">
            <option value="">Any completion</option>
            <option value="open">Not completed</option>
            <option value="zero">0% progress</option>
            <option value="partial">Partially done</option>
            <option value="done">Completed</option>
          </NativeSelect>
          {tags.length ? (
            <NativeSelect value={f.tagId} onChange={(e) => set("tagId", e.target.value)} className="w-auto" aria-label="Tag">
              <option value="">Any tag</option>
              {tags.map((g) => (
                <option key={g.id} value={g.id}>
                  #{g.name}
                </option>
              ))}
            </NativeSelect>
          ) : null}
          <NativeSelect value={f.level} onChange={(e) => set("level", e.target.value)} className="w-auto" aria-label="Level">
            <option value="all">Tasks & subtasks</option>
            <option value="top">Top-level tasks only</option>
            <option value="sub">Subtasks only</option>
          </NativeSelect>
          {activeFilters ? (
            <Button variant="ghost" size="sm" onClick={() => setF(EMPTY)}>
              <X /> Clear ({activeFilters})
            </Button>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="w-auto" aria-label="Sort">
              <option value="due">Sort: due date</option>
              <option value="priority">Sort: priority</option>
              <option value="progress">Sort: progress</option>
              <option value="created">Sort: created (newest)</option>
              <option value="updated">Sort: recently updated</option>
              <option value="project">Sort: project name</option>
              <option value="name">Sort: task name</option>
            </NativeSelect>
            <Segmented
              value={group}
              onChange={setGroup}
              options={[
                { value: "none", label: "List" },
                { value: "project", label: "Project" },
                { value: "status", label: "Status" },
                { value: "priority", label: "Priority" },
                { value: "month", label: "Month" },
              ]}
            />
          </div>
        </div>
      </div>

      <p className="mb-2 text-xs text-muted-foreground">
        Showing {filtered.length} of {tasks.length}
      </p>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="h-8 w-8" />}
          title={tasks.length ? "No tasks match" : "No tasks yet"}
          description={tasks.length ? "Adjust or clear the filters." : projects.length ? "Create a task to get started." : "Create a project first, then add tasks to it."}
          action={
            !tasks.length && !projects.length ? (
              <Link href="/projects" className="text-sm text-primary hover:underline">
                Go to projects
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g.key}>
              {g.label ? (
                <h2 className="mb-1.5 flex items-center gap-2 text-sm font-semibold">
                  {g.label} <span className="text-xs font-normal text-muted-foreground">{g.items.length}</span>
                </h2>
              ) : null}
              <div className="overflow-x-auto rounded-xl border bg-card">
                <table className="w-full min-w-[900px] text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="px-3 py-2 font-medium">Task</th>
                      <th className="px-3 py-2 font-medium">Project</th>
                      <th className="px-3 py-2 font-medium">Priority</th>
                      <th className="px-3 py-2 font-medium">Dates</th>
                      <th className="w-32 px-3 py-2 font-medium">Progress</th>
                      <th className="px-3 py-2 font-medium">Hours</th>
                      <th className="w-36 px-3 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.items.map((t) => {
                      const late = !isDone(t.status) && t.dueDate < today;
                      return (
                        <tr key={t.id} className="border-b last:border-0 hover:bg-accent/40">
                          <td className="max-w-[340px] px-3 py-2">
                            <button type="button" onClick={() => openTask(t.id)} className="block w-full text-left">
                              {t.parentName ? <span className="block truncate text-[11px] text-muted-foreground">↳ {t.parentName}</span> : null}
                              <span className={cn("block truncate font-medium hover:underline", t.status === "COMPLETED" && "text-muted-foreground line-through")}>{t.name}</span>
                              <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                                {t.subtaskCount ? (
                                  <span>
                                    <ListTree className="mr-0.5 inline h-3 w-3" />
                                    {t.subtaskDoneCount}/{t.subtaskCount}
                                  </span>
                                ) : null}
                                {t.checklistTotal ? (
                                  <span>
                                    <CheckSquare className="mr-0.5 inline h-3 w-3" />
                                    {t.checklistDone}/{t.checklistTotal}
                                  </span>
                                ) : null}
                                {t.recurrence ? <Repeat className="h-3 w-3" aria-label="Recurring" /> : null}
                                {t.tags.slice(0, 3).map((tag) => (
                                  <TagChip key={tag.id} name={tag.name} color={tag.color} />
                                ))}
                                {t.isSample ? <SampleBadge /> : null}
                              </span>
                            </button>
                          </td>
                          <td className="px-3 py-2">
                            <Link href={`/projects/${t.projectId}`} className="flex max-w-[180px] items-center gap-1.5 truncate text-xs hover:underline">
                              <ColorDot color={t.projectColor} /> <span className="truncate">{t.projectName}</span>
                            </Link>
                          </td>
                          <td className="px-3 py-2">
                            <PriorityBadge priority={t.priority} />
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-xs">
                            <span className="text-muted-foreground">{formatRange(t.startDate, t.dueDate)}</span>
                            <span className={cn("block text-[11px]", late ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                              {late ? <CircleAlert className="mr-0.5 inline h-3 w-3" /> : null}
                              {isDone(t.status) ? `due ${formatDate(t.dueDate, "short")}` : relativeDays(t.dueDate, today)}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            <ProgressBar value={t.progress} showLabel />
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums text-muted-foreground">
                            {t.estimatedHours != null || t.actualHours != null ? `${t.actualHours ?? 0} / ${t.estimatedHours ?? "–"}h` : "—"}
                          </td>
                          <td className="px-3 py-2">
                            <NativeSelect
                              value={t.status}
                              onChange={(e) => setStatus(t, e.target.value as TaskStatusValue)}
                              className="h-7 text-xs"
                              aria-label={`Status of ${t.name}`}
                            >
                              {TASK_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {STATUS_LABEL[s]}
                                </option>
                              ))}
                            </NativeSelect>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
