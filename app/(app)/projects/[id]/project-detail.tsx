"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarRange,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Copy,
  Flag,
  GanttChart,
  ListTree,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Repeat,
  StickyNote,
  Trash2,
  Wallet,
} from "lucide-react";
import { useApp } from "@/components/app-context";
import { Gantt } from "@/components/gantt/gantt";
import { NotesPanel } from "@/components/notes/notes-panel";
import { AttachmentsPanel } from "@/components/attachments/attachments-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, EmptyState } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/input";
import { ProgressBar, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MilestoneBadge, PriorityBadge, PriorityFlag, SampleBadge, StatusBadge, TagChip } from "@/components/badges";
import { api, errorMessage } from "@/lib/client-api";
import { STATUS_LABEL, TASK_STATUSES, type TaskStatusValue } from "@/lib/constants";
import { diffDays, formatDate, formatDateTime, formatRange, relativeDays } from "@/lib/dates";
import type {
  AttachmentDTO,
  CategoryDTO,
  GanttDependency,
  GanttProject,
  MilestoneDTO,
  NoteDTO,
  ProjectDTO,
  TaskDTO,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export function ProjectDetail({
  project: p,
  tasks,
  milestones,
  notes,
  attachments,
  timeline,
  categories,
  year,
  yearRange,
  initialTab,
}: {
  project: ProjectDTO;
  tasks: TaskDTO[];
  milestones: MilestoneDTO[];
  notes: NoteDTO[];
  attachments: AttachmentDTO[];
  timeline: { projects: GanttProject[]; dependencies: GanttDependency[] };
  categories: CategoryDTO[];
  year: number;
  yearRange: [number, number];
  initialTab?: string;
}) {
  const router = useRouter();
  const { editProject, newTask, newMilestone, editMilestone, confirm, today, user } = useApp();
  const tabs = ["overview", "tasks", "timeline", "milestones", "notes", "files"];
  const [tab, setTab] = React.useState(initialTab && tabs.includes(initialTab) ? initialTab : "overview");

  const refresh = () => router.refresh();
  const overdue = p.endDate < today && p.status !== "COMPLETED" && p.status !== "CANCELLED";
  const span = diffDays(p.startDate, p.endDate) + 1;
  const elapsed = Math.min(span, Math.max(0, diffDays(p.startDate, today) + 1));
  const expected = Math.round((elapsed / span) * 100);

  async function duplicate() {
    try {
      const res = await api<{ id: string }>(`/api/projects/${p.id}/duplicate`, { method: "POST" });
      toast.success("Project duplicated");
      router.push(`/projects/${res.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }
  async function archive() {
    try {
      await api(`/api/projects/${p.id}/archive`, { method: "POST", body: { archived: !p.archived } });
      toast.success(p.archived ? "Project restored" : "Project archived");
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }
  async function remove() {
    const ok = await confirm({
      title: `Delete “${p.name}”?`,
      description: `This permanently deletes ${p.taskCount} tasks, ${p.milestoneCount} milestones, notes and files of this project.`,
      confirmLabel: "Delete project",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/api/projects/${p.id}`, { method: "DELETE" });
      toast.success("Project deleted");
      router.push("/projects");
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <div>
      <Link href="/projects" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" /> Projects
      </Link>

      <div className="mb-5 flex flex-wrap items-start gap-3">
        <span className="mt-1.5 h-4 w-4 shrink-0 rounded" style={{ background: p.color }} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{p.name}</h1>
            {p.isSample ? <SampleBadge /> : null}
            {p.archived ? <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">Archived</span> : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="font-mono">{p.code}</span>
            {p.categoryName ? <span>{p.categoryName}</span> : null}
            <span className={cn(overdue && "font-medium text-red-600 dark:text-red-400")}>
              <CalendarRange className="mr-1 inline h-3.5 w-3.5" />
              {formatRange(p.startDate, p.endDate)} · {span} days
            </span>
            <StatusBadge status={p.status} />
            <PriorityBadge priority={p.priority} />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => newTask({ projectId: p.id, openAfterCreate: true })}>
            <Plus /> Task
          </Button>
          <Button variant="outline" onClick={() => editProject(p)}>
            <Pencil /> Edit
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="More actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => newMilestone({ projectId: p.id })}>
                <Flag /> Add milestone
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={duplicate}>
                <Copy /> Duplicate project
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={archive}>
                {p.archived ? <ArchiveRestore /> : <Archive />} {p.archived ? "Restore from archive" : "Archive"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={remove} className="text-red-600 focus:text-red-600 dark:text-red-400">
                <Trash2 /> Delete project
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Progress" value={`${p.progress}%`} sub={p.autoProgress ? "auto from tasks" : "set manually"}>
          <ProgressBar value={p.progress} color={p.color} className="mt-2" />
        </Stat>
        <Stat label="Expected by today" value={`${expected}%`} sub={p.progress + 10 < expected ? "behind schedule" : "on track"} tone={p.progress + 10 < expected ? "text-amber-600 dark:text-amber-400" : undefined} />
        <Stat label="Tasks" value={`${p.completedTaskCount}/${p.taskCount}`} sub={p.overdueTaskCount ? `${p.overdueTaskCount} overdue` : "none overdue"} tone={p.overdueTaskCount ? "text-red-600 dark:text-red-400" : undefined} />
        <Stat label="Deadline" value={formatDate(p.endDate, "short")} sub={relativeDays(p.endDate, today)} tone={overdue ? "text-red-600 dark:text-red-400" : undefined} />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="tasks">
            <ListTree /> Tasks <span className="opacity-60">{tasks.length}</span>
          </TabsTrigger>
          <TabsTrigger value="timeline">
            <GanttChart /> Timeline
          </TabsTrigger>
          <TabsTrigger value="milestones">
            <Flag /> Milestones <span className="opacity-60">{milestones.length}</span>
          </TabsTrigger>
          <TabsTrigger value="notes">
            <StickyNote /> Notes <span className="opacity-60">{notes.length}</span>
          </TabsTrigger>
          <TabsTrigger value="files">
            <Paperclip /> Files <span className="opacity-60">{attachments.length}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>Description</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="whitespace-pre-wrap text-sm text-muted-foreground">{p.description || "No description."}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Expected outcome</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="whitespace-pre-wrap text-sm text-muted-foreground">{p.expectedOutcome || "Not defined yet."}</p>
                </CardContent>
              </Card>
              {p.notes ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Project notes</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="whitespace-pre-wrap text-sm text-muted-foreground">{p.notes}</p>
                  </CardContent>
                </Card>
              ) : null}
            </div>
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Details</CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="space-y-2 text-sm">
                    <Row label="Code" value={<span className="font-mono">{p.code}</span>} />
                    <Row label="Category" value={p.categoryName ?? "—"} />
                    <Row label="Start" value={formatDate(p.startDate)} />
                    <Row label="End" value={formatDate(p.endDate)} />
                    <Row label="Budget" value={p.budget != null ? <span className="inline-flex items-center gap-1"><Wallet className="h-3.5 w-3.5" />{p.budget.toLocaleString("en-US")}</span> : "—"} />
                    <Row label="Milestones" value={p.milestoneCount} />
                    <Row label="Created" value={formatDateTime(p.createdAt, user.timezone)} />
                    <Row label="Updated" value={formatDateTime(p.updatedAt, user.timezone)} />
                    {p.completedAt ? <Row label="Completed" value={formatDateTime(p.completedAt, user.timezone)} /> : null}
                  </dl>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Next milestones</CardTitle>
                  <Button size="xs" variant="ghost" onClick={() => newMilestone({ projectId: p.id })}>
                    <Plus /> Add
                  </Button>
                </CardHeader>
                <CardContent>
                  {milestones.filter((m) => m.status === "PENDING").slice(0, 4).length ? (
                    <ul className="space-y-2">
                      {milestones
                        .filter((m) => m.status === "PENDING")
                        .slice(0, 4)
                        .map((m) => (
                          <li key={m.id}>
                            <button type="button" onClick={() => editMilestone(m)} className="flex w-full items-center gap-2 text-left text-sm hover:underline">
                              <span className="h-2 w-2 rotate-45 bg-amber-500" />
                              <span className="min-w-0 flex-1 truncate">{m.name}</span>
                              <span className="text-xs text-muted-foreground">{formatDate(m.targetDate, "short")}</span>
                            </button>
                          </li>
                        ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted-foreground">No pending milestones.</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="tasks">
          <TaskTree projectId={p.id} tasks={tasks} />
        </TabsContent>

        <TabsContent value="timeline">
          {yearRange[0] !== yearRange[1] ? (
            <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
              Year:
              {Array.from({ length: yearRange[1] - yearRange[0] + 1 }, (_, i) => yearRange[0] + i).map((y) => (
                <Link
                  key={y}
                  href={`/projects/${p.id}?tab=timeline&year=${y}`}
                  className={cn("rounded px-2 py-0.5", y === year ? "bg-primary text-primary-foreground" : "hover:bg-accent")}
                >
                  {y}
                </Link>
              ))}
            </div>
          ) : null}
          <Gantt
            key={year}
            projects={timeline.projects}
            dependencies={timeline.dependencies}
            year={year}
            categories={categories}
            storageKey={`project-${p.id}`}
            compact
            height="min(70vh, 640px)"
          />
        </TabsContent>

        <TabsContent value="milestones">
          <div className="mb-3 flex justify-end">
            <Button size="sm" onClick={() => newMilestone({ projectId: p.id })}>
              <Plus /> Add milestone
            </Button>
          </div>
          {milestones.length === 0 ? (
            <EmptyState icon={<Flag className="h-7 w-7" />} title="No milestones" description="Milestones mark key checkpoints and show as diamonds on the timeline." />
          ) : (
            <div className="overflow-hidden rounded-xl border bg-card">
              {milestones.map((m) => {
                const missed = m.status === "PENDING" && m.targetDate < today;
                return (
                  <button
                    type="button"
                    key={m.id}
                    onClick={() => editMilestone(m)}
                    className="flex w-full items-center gap-3 border-b px-4 py-3 text-left last:border-0 hover:bg-accent/40"
                  >
                    <span className="h-3 w-3 shrink-0 rotate-45 rounded-[2px]" style={{ background: m.status === "ACHIEVED" ? "#10b981" : missed ? "#ef4444" : "#f59e0b" }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{m.name}</span>
                      {m.description ? <span className="block truncate text-xs text-muted-foreground">{m.description}</span> : null}
                    </span>
                    <span className={cn("text-right text-xs", missed ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                      {formatDate(m.targetDate)}
                      <span className="block text-[10px]">{m.completionDate ? `done ${formatDate(m.completionDate, "short")}` : relativeDays(m.targetDate, today)}</span>
                    </span>
                    <MilestoneBadge status={m.status} />
                  </button>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="notes">
          <NotesPanel notes={notes} projectId={p.id} onChanged={refresh} />
        </TabsContent>

        <TabsContent value="files">
          <AttachmentsPanel attachments={attachments} projectId={p.id} onChanged={refresh} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Stat({ label, value, sub, tone, children }: { label: string; value: React.ReactNode; sub?: string; tone?: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-xl font-semibold tabular-nums", tone)}>{value}</p>
      {sub ? <p className="text-[11px] text-muted-foreground">{sub}</p> : null}
      {children}
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}

/** Project task tree (task → subtask) with inline status changes. */
export function TaskTree({ projectId, tasks }: { projectId: string; tasks: TaskDTO[] }) {
  const router = useRouter();
  const { openTask, newTask, today } = useApp();
  const [collapsed, setCollapsed] = React.useState<Set<string>>(new Set());
  const [hideDone, setHideDone] = React.useState(false);
  const top = tasks.filter((t) => !t.parentId);
  const kids = React.useMemo(() => {
    const m = new Map<string, TaskDTO[]>();
    tasks.forEach((t) => t.parentId && m.set(t.parentId, [...(m.get(t.parentId) ?? []), t]));
    return m;
  }, [tasks]);

  async function setStatus(t: TaskDTO, status: TaskStatusValue) {
    try {
      const res = await api<{ nextOccurrenceId?: string | null }>(`/api/tasks/${t.id}`, { method: "PATCH", body: { status } });
      toast.success(`“${t.name}” → ${STATUS_LABEL[status]}`, res.nextOccurrenceId ? { description: "Next recurring occurrence created." } : undefined);
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const visible = (t: TaskDTO) => !hideDone || (t.status !== "COMPLETED" && t.status !== "CANCELLED");

  const line = (t: TaskDTO, depth: 0 | 1) => {
    const children = kids.get(t.id) ?? [];
    const open = !collapsed.has(t.id);
    const late = t.dueDate < today && t.status !== "COMPLETED" && t.status !== "CANCELLED";
    return (
      <React.Fragment key={t.id}>
        <div className={cn("group flex items-center gap-2 border-b px-3 py-2 last:border-0 hover:bg-accent/40", depth === 1 && "pl-10")}>
          {depth === 0 ? (
            children.length ? (
              <button
                type="button"
                className="rounded p-0.5 hover:bg-background"
                onClick={() =>
                  setCollapsed((s) => {
                    const n = new Set(s);
                    if (n.has(t.id)) n.delete(t.id);
                    else n.add(t.id);
                    return n;
                  })
                }
                aria-label={open ? "Collapse" : "Expand"}
              >
                {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>
            ) : (
              <span className="w-[18px]" />
            )
          ) : null}
          <PriorityFlag priority={t.priority} />
          <button type="button" onClick={() => openTask(t.id)} className="min-w-0 flex-1 text-left">
            <span className={cn("block truncate text-sm hover:underline", t.status === "COMPLETED" && "text-muted-foreground line-through")}>{t.name}</span>
            <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
              <span className={cn(late && "font-medium text-red-600 dark:text-red-400")}>
                {late ? <CircleAlert className="mr-0.5 inline h-3 w-3" /> : null}
                {formatRange(t.startDate, t.dueDate)}
              </span>
              {children.length ? (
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
              {t.recurrence ? <Repeat className="inline h-3 w-3" /> : null}
              {t.tags.slice(0, 3).map((g) => (
                <TagChip key={g.id} name={g.name} color={g.color} />
              ))}
            </span>
          </button>
          <ProgressBar value={t.progress} className="hidden w-24 md:flex" showLabel />
          <NativeSelect
            value={t.status}
            onChange={(e) => setStatus(t, e.target.value as TaskStatusValue)}
            className="h-7 w-32 text-xs"
            aria-label={`Status of ${t.name}`}
          >
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </NativeSelect>
          {depth === 0 ? (
            <Button
              size="icon-xs"
              variant="ghost"
              className="opacity-0 group-hover:opacity-100"
              onClick={() => newTask({ projectId, parentId: t.id, startDate: t.startDate, dueDate: t.dueDate })}
              aria-label="Add subtask"
              title="Add subtask"
            >
              <Plus />
            </Button>
          ) : (
            <span className="w-6" />
          )}
        </div>
        {depth === 0 && open ? children.filter(visible).map((c) => line(c, 1)) : null}
      </React.Fragment>
    );
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} className="accent-[hsl(var(--primary))]" />
          Hide completed
        </label>
        <Button size="sm" onClick={() => newTask({ projectId, openAfterCreate: true })}>
          <Plus /> Add task
        </Button>
      </div>
      {top.length === 0 ? (
        <EmptyState icon={<ListTree className="h-7 w-7" />} title="No tasks yet" description="Break the project into tasks, subtasks and checklists." />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">{top.filter((t) => visible(t) || (kids.get(t.id) ?? []).some(visible)).map((t) => line(t, 0))}</div>
      )}
    </div>
  );
}
