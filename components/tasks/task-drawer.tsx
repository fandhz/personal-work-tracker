"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft,
  CalendarClock,
  Copy,
  ExternalLink,
  GitBranch,
  ListChecks,
  Loader2,
  MessageSquare,
  MoreHorizontal,
  NotebookPen,
  Paperclip,
  Plus,
  Repeat,
  Trash2,
  X,
} from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useApp } from "../app-context";
import { Button } from "../ui/button";
import { Dialog, SheetContent } from "../ui/dialog";
import { Input, NativeSelect, Textarea } from "../ui/input";
import { Checkbox, ProgressBar, Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/misc";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { PriorityFlag, SampleBadge, StatusBadge } from "../badges";
import { TagPicker } from "./tag-picker";
import { NotesPanel } from "../notes/notes-panel";
import { AttachmentsPanel } from "../attachments/attachments-panel";
import { api, errorMessage } from "@/lib/client-api";
import { PRIORITIES, PRIORITY_LABEL, RECURRENCE_FREQUENCIES, RECURRENCE_LABEL, STATUS_LABEL, TASK_STATUSES } from "@/lib/constants";
import type { TaskDTO, TaskDetailDTO } from "@/lib/types";
import { WEEKDAYS_SHORT, formatDate, formatDateTime, relativeDays } from "@/lib/dates";
import { describeRecurrence } from "@/lib/recurrence";
import { cn } from "@/lib/utils";

export function TaskDrawer({
  taskId,
  onOpenTask,
  onClose,
}: {
  taskId: string | null;
  onOpenTask: (id: string) => void;
  onClose: () => void;
}) {
  const { refresh, confirm, newTask, projects, today } = useApp();
  const [task, setTask] = React.useState<TaskDetailDTO | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [history, setHistory] = React.useState<string[]>([]);
  const [tab, setTab] = React.useState("work");

  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  // Only the most recent request may update the drawer (fast A→B clicks, Back, close mid-load).
  const latestRequest = React.useRef<string | null>(null);
  const load = React.useCallback(async (id: string) => {
    latestRequest.current = id;
    setLoading(true);
    try {
      const detail = await api<TaskDetailDTO>(`/api/tasks/${id}`);
      if (latestRequest.current === id) setTask(detail);
    } catch (e) {
      if (latestRequest.current !== id) return;
      toast.error(errorMessage(e));
      onCloseRef.current();
    } finally {
      if (latestRequest.current === id) setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (taskId) {
      setTask((t) => (t?.id === taskId ? t : null));
      load(taskId);
    } else {
      latestRequest.current = null;
      setTask(null);
      setHistory([]);
      setTab("work");
    }
  }, [taskId, load]);

  const reload = React.useCallback(async () => {
    if (taskId) await load(taskId);
    refresh();
  }, [taskId, load, refresh]);

  async function patch(body: Record<string, unknown>, msg?: string) {
    if (!task) return;
    try {
      const res = await api<TaskDTO & { nextOccurrenceId?: string | null }>(`/api/tasks/${task.id}`, { method: "PATCH", body });
      if (msg) toast.success(msg);
      if (res.nextOccurrenceId) toast.success("Next recurring occurrence created");
      await reload();
    } catch (e) {
      toast.error(errorMessage(e));
      await load(task.id);
    }
  }

  function navigate(id: string) {
    if (task) setHistory((h) => [...h, task.id]);
    onOpenTask(id);
  }
  function back() {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    onOpenTask(prev);
  }

  async function duplicate() {
    if (!task) return;
    try {
      const res = await api<{ id: string }>(`/api/tasks/${task.id}/duplicate`, { method: "POST" });
      toast.success("Task duplicated");
      refresh();
      onOpenTask(res.id);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function remove() {
    if (!task) return;
    const ok = await confirm({
      title: `Delete “${task.name}”?`,
      description:
        task.subtaskCount > 0
          ? `This also deletes its ${task.subtaskCount} subtask(s), checklist, comments and attachments.`
          : "This deletes the task with its checklist, comments and attachments.",
      destructive: true,
      confirmLabel: "Delete task",
    });
    if (!ok) return;
    try {
      await api(`/api/tasks/${task.id}`, { method: "DELETE" });
      toast.success("Task deleted");
      refresh();
      if (task.parentId) onOpenTask(task.parentId);
      else onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const derived = !!task && (task.subtaskCount > 0 || task.checklistTotal > 0);
  const overdue = !!task && task.status !== "COMPLETED" && task.status !== "CANCELLED" && task.dueDate < today;

  return (
    <Dialog open={!!taskId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent aria-describedby={undefined} className="sm:max-w-2xl">
        <DialogPrimitive.Title className="sr-only">{task?.name ?? "Task"}</DialogPrimitive.Title>
        {!task ? (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          <>
            {/* header */}
            <div className="flex items-center gap-2 border-b px-4 py-2.5">
              {history.length ? (
                <Button size="icon-sm" variant="ghost" onClick={back} aria-label="Back">
                  <ArrowLeft />
                </Button>
              ) : null}
              <div className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                <Link href={`/projects/${task.projectId}`} onClick={onClose} className="font-medium hover:text-foreground">
                  {task.projectCode}
                </Link>
                <span> / {task.projectName}</span>
                {task.parentId ? (
                  <>
                    <span> / </span>
                    <button type="button" className="hover:text-foreground hover:underline" onClick={() => navigate(task.parentId!)}>
                      {task.parentName}
                    </button>
                  </>
                ) : null}
              </div>
              {loading ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="icon-sm" variant="ghost" aria-label="Task actions">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onSelect={duplicate}>
                    <Copy /> Duplicate task
                  </DropdownMenuItem>
                  {!task.parentId ? (
                    <DropdownMenuItem onSelect={() => newTask({ projectId: task.projectId, parentId: task.id, startDate: task.startDate, dueDate: task.dueDate })}>
                      <Plus /> Add subtask
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem asChild>
                    <Link href={`/projects/${task.projectId}`} onClick={onClose}>
                      <ExternalLink /> Open project
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive onSelect={remove}>
                    <Trash2 /> Delete task
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <DialogPrimitive.Close asChild>
                <Button size="icon-sm" variant="ghost" aria-label="Close">
                  <X />
                </Button>
              </DialogPrimitive.Close>
            </div>

            <div className="flex-1 overflow-y-auto scrollbar-thin">
              <div className="space-y-5 px-5 py-4">
                {/* title */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={task.status} />
                    <PriorityFlag priority={task.priority} />
                    {task.isSample ? <SampleBadge /> : null}
                    {task.recurrence ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        <Repeat className="h-3 w-3" /> {describeRecurrence(task.recurrence)}
                      </span>
                    ) : null}
                    {overdue ? (
                      <span className="rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
                        Overdue · {relativeDays(task.dueDate, today)}
                      </span>
                    ) : null}
                  </div>
                  <InlineText
                    value={task.name}
                    onSave={(name) => patch({ name })}
                    className="text-lg font-semibold"
                    ariaLabel="Task name"
                  />
                </div>

                {/* properties */}
                <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                  <Prop label="Status">
                    <NativeSelect className="h-8 text-xs" value={task.status} onChange={(e) => patch({ status: e.target.value })}>
                      {TASK_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </option>
                      ))}
                    </NativeSelect>
                  </Prop>
                  <Prop label="Priority">
                    <NativeSelect className="h-8 text-xs" value={task.priority} onChange={(e) => patch({ priority: e.target.value })}>
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {PRIORITY_LABEL[p]}
                        </option>
                      ))}
                    </NativeSelect>
                  </Prop>
                  <Prop label="Project">
                    <NativeSelect
                      className="h-8 text-xs"
                      value={task.projectId}
                      disabled={!!task.parentId}
                      onChange={(e) => patch({ projectId: e.target.value }, "Moved to project")}
                    >
                      {projects.some((p) => p.id === task.projectId) ? null : <option value={task.projectId}>{task.projectName}</option>}
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} · {p.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </Prop>
                  <Prop label="Start date">
                    <DateInput value={task.startDate} onSave={(startDate) => patch({ startDate })} max={task.dueDate} />
                  </Prop>
                  <Prop label="Due date">
                    <DateInput value={task.dueDate} onSave={(dueDate) => patch({ dueDate })} min={task.startDate} />
                  </Prop>
                  <Prop label="Reminder (days before)">
                    <NumberInput
                      value={task.reminderDaysBefore}
                      onSave={(v) => patch({ reminderDaysBefore: v === null ? null : Math.round(v) })}
                      placeholder="Default"
                    />
                  </Prop>
                  <Prop label="Estimated (hours)">
                    <NumberInput value={task.estimatedHours} onSave={(v) => patch({ estimatedHours: v })} />
                  </Prop>
                  <Prop label="Actual (hours)">
                    <NumberInput value={task.actualHours} onSave={(v) => patch({ actualHours: v })} />
                  </Prop>
                  <Prop label={derived ? "Progress (automatic)" : "Progress"}>
                    {derived ? (
                      <ProgressBar value={task.progress} showLabel className="h-8" />
                    ) : (
                      <ProgressSlider value={task.progress} onSave={(progress) => patch({ progress })} />
                    )}
                  </Prop>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">Tags</p>
                  <TagPicker value={task.tags.map((t) => t.id)} onChange={(tagIds) => patch({ tagIds })} />
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">Description</p>
                  <InlineTextarea value={task.description ?? ""} onSave={(description) => patch({ description })} placeholder="Add a description…" />
                </div>

                <Tabs value={tab} onValueChange={setTab}>
                  <TabsList className="flex w-full flex-wrap justify-start">
                    <TabsTrigger value="work">
                      <ListChecks /> Subtasks & checklist
                    </TabsTrigger>
                    <TabsTrigger value="deps">
                      <GitBranch /> Dependencies
                    </TabsTrigger>
                    <TabsTrigger value="repeat">
                      <Repeat /> Repeat
                    </TabsTrigger>
                    <TabsTrigger value="comments">
                      <MessageSquare /> Comments {task.comments.length ? `(${task.comments.length})` : ""}
                    </TabsTrigger>
                    <TabsTrigger value="notes">
                      <NotebookPen /> Notes {task.notesList.length ? `(${task.notesList.length})` : ""}
                    </TabsTrigger>
                    <TabsTrigger value="files">
                      <Paperclip /> Files {task.attachments.length ? `(${task.attachments.length})` : ""}
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="work" className="space-y-6">
                    {!task.parentId ? (
                      <SubtaskList task={task} onOpen={navigate} onChanged={reload} />
                    ) : null}
                    <ChecklistEditor task={task} onChanged={reload} />
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">Notes</p>
                      <InlineTextarea value={task.notes ?? ""} onSave={(notes) => patch({ notes })} placeholder="Quick notes…" />
                    </div>
                  </TabsContent>
                  <TabsContent value="deps">
                    <DependencyEditor task={task} onOpen={navigate} onChanged={reload} />
                  </TabsContent>
                  <TabsContent value="repeat">
                    <RecurrenceEditor task={task} onChanged={reload} />
                  </TabsContent>
                  <TabsContent value="comments">
                    <Comments task={task} onChanged={reload} />
                  </TabsContent>
                  <TabsContent value="notes">
                    <NotesPanel notes={task.notesList} taskId={task.id} onChanged={reload} />
                  </TabsContent>
                  <TabsContent value="files">
                    <AttachmentsPanel attachments={task.attachments} taskId={task.id} onChanged={reload} />
                  </TabsContent>
                </Tabs>

                <p className="pb-2 text-[11px] text-muted-foreground">
                  Created {formatDateTime(task.createdAt)} · Last updated {formatDateTime(task.updatedAt)}
                  {task.completedAt ? ` · Completed ${formatDateTime(task.completedAt)}` : ""}
                </p>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Dialog>
  );
}

// ── small inline editors ────────────────────────────────────
function Prop({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

function InlineText({ value, onSave, className, ariaLabel }: { value: string; onSave: (v: string) => void; className?: string; ariaLabel: string }) {
  const [v, setV] = React.useState(value);
  React.useEffect(() => setV(value), [value]);
  return (
    <input
      aria-label={ariaLabel}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v.trim() && v !== value && onSave(v.trim())}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className={cn("-mx-1.5 w-full rounded-md bg-transparent px-1.5 py-0.5 outline-none hover:bg-accent/60 focus:bg-accent/60", className)}
      maxLength={300}
    />
  );
}

function InlineTextarea({ value, onSave, placeholder }: { value: string; onSave: (v: string) => void; placeholder?: string }) {
  const [v, setV] = React.useState(value);
  React.useEffect(() => setV(value), [value]);
  return (
    <Textarea value={v} placeholder={placeholder} rows={3} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} />
  );
}

function DateInput({ value, onSave, min, max }: { value: string; onSave: (v: string) => void; min?: string; max?: string }) {
  const [v, setV] = React.useState(value);
  React.useEffect(() => setV(value), [value]);
  return (
    <Input
      type="date"
      className="h-8 text-xs"
      value={v}
      min={min}
      max={max}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v && v !== value && onSave(v)}
    />
  );
}

function NumberInput({ value, onSave, placeholder }: { value: number | null; onSave: (v: number | null) => void; placeholder?: string }) {
  const [v, setV] = React.useState(value === null ? "" : String(value));
  React.useEffect(() => setV(value === null ? "" : String(value)), [value]);
  return (
    <Input
      type="number"
      min={0}
      step="0.5"
      className="h-8 text-xs"
      value={v}
      placeholder={placeholder ?? "—"}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        const next = v === "" ? null : Number(v);
        if (next !== value && (next === null || Number.isFinite(next))) onSave(next);
      }}
    />
  );
}

function ProgressSlider({ value, onSave }: { value: number; onSave: (v: number) => void }) {
  const [v, setV] = React.useState(value);
  React.useEffect(() => setV(value), [value]);
  return (
    <div className="flex h-8 items-center gap-2">
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={v}
        onChange={(e) => setV(Number(e.target.value))}
        onPointerUp={() => v !== value && onSave(v)}
        onKeyUp={() => v !== value && onSave(v)}
        className="min-w-0 flex-1 accent-primary"
        aria-label="Progress"
      />
      <span className="w-9 text-right text-xs tabular-nums">{v}%</span>
    </div>
  );
}

// ── Subtasks ────────────────────────────────────────────────
function SubtaskList({ task, onOpen, onChanged }: { task: TaskDetailDTO; onOpen: (id: string) => void; onChanged: () => void }) {
  const [name, setName] = React.useState("");
  const [adding, setAdding] = React.useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setAdding(true);
    try {
      await api("/api/tasks", {
        method: "POST",
        body: { projectId: task.projectId, parentId: task.id, name: name.trim(), startDate: task.startDate, dueDate: task.dueDate },
      });
      setName("");
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAdding(false);
    }
  }

  async function toggle(s: TaskDTO, done: boolean) {
    try {
      await api(`/api/tasks/${s.id}`, { method: "PATCH", body: { status: done ? "COMPLETED" : "IN_PROGRESS" } });
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  const done = task.subtasks.filter((s) => s.status === "COMPLETED").length;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold">
          Subtasks <span className="font-normal text-muted-foreground">{task.subtasks.length ? `${done}/${task.subtasks.length}` : ""}</span>
        </p>
      </div>
      {task.subtasks.length ? (
        <ul className="divide-y rounded-lg border">
          {task.subtasks.map((s) => (
            <li key={s.id} className="flex items-center gap-2.5 px-3 py-2">
              <Checkbox checked={s.status === "COMPLETED"} onCheckedChange={(v) => toggle(s, v === true)} aria-label={`Complete ${s.name}`} />
              <button
                type="button"
                onClick={() => onOpen(s.id)}
                className={cn("min-w-0 flex-1 truncate text-left text-sm hover:underline", s.status === "COMPLETED" && "text-muted-foreground line-through")}
              >
                {s.name}
              </button>
              <span className="hidden text-[11px] text-muted-foreground sm:inline">{formatDate(s.dueDate, "short")}</span>
              <ProgressBar value={s.progress} className="w-16" />
              <StatusBadge status={s.status} className="hidden md:inline-flex" />
            </li>
          ))}
        </ul>
      ) : null}
      <form onSubmit={add} className="flex gap-2">
        <Input className="h-8 text-sm" placeholder="Add a subtask…" value={name} onChange={(e) => setName(e.target.value)} maxLength={300} />
        <Button size="sm" type="submit" variant="secondary" disabled={adding || !name.trim()}>
          <Plus /> Add
        </Button>
      </form>
    </div>
  );
}

// ── Checklist ───────────────────────────────────────────────
function ChecklistEditor({ task, onChanged }: { task: TaskDetailDTO; onChanged: () => void }) {
  const [text, setText] = React.useState("");
  const [items, setItems] = React.useState(task.checklist);
  React.useEffect(() => setItems(task.checklist), [task.checklist]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      await api(`/api/tasks/${task.id}/checklist`, { method: "POST", body: { text: text.trim() } });
      setText("");
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  async function update(id: string, body: { done?: boolean; text?: string }) {
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...body } : x)));
    try {
      await api(`/api/checklist/${id}`, { method: "PATCH", body });
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
      onChanged();
    }
  }
  async function remove(id: string) {
    try {
      await api(`/api/checklist/${id}`, { method: "DELETE" });
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  const done = items.filter((i) => i.done).length;
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold">
        Checklist <span className="font-normal text-muted-foreground">{items.length ? `${done}/${items.length}` : ""}</span>
      </p>
      {items.length ? <ProgressBar value={(done / items.length) * 100} color="#10b981" /> : null}
      <ul className="space-y-1">
        {items.map((i) => (
          <li key={i.id} className="group flex items-center gap-2.5 rounded-md px-1 py-1 hover:bg-accent/50">
            <Checkbox checked={i.done} onCheckedChange={(v) => update(i.id, { done: v === true })} aria-label={i.text} />
            <ChecklistText value={i.text} done={i.done} onSave={(t) => update(i.id, { text: t })} />
            <button
              type="button"
              onClick={() => remove(i.id)}
              className="opacity-0 transition group-hover:opacity-100 focus:opacity-100"
              aria-label={`Remove ${i.text}`}
            >
              <X className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex gap-2">
        <Input className="h-8 text-sm" placeholder="Add checklist item…" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} />
        <Button size="sm" type="submit" variant="secondary" disabled={!text.trim()}>
          <Plus /> Add
        </Button>
      </form>
    </div>
  );
}

function ChecklistText({ value, done, onSave }: { value: string; done: boolean; onSave: (v: string) => void }) {
  const [v, setV] = React.useState(value);
  React.useEffect(() => setV(value), [value]);
  return (
    <input
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v.trim() && v !== value && onSave(v.trim())}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className={cn("min-w-0 flex-1 bg-transparent text-sm outline-none", done && "text-muted-foreground line-through")}
      aria-label="Checklist item text"
    />
  );
}

// ── Dependencies ────────────────────────────────────────────
function DependencyEditor({ task, onOpen, onChanged }: { task: TaskDetailDTO; onOpen: (id: string) => void; onChanged: () => void }) {
  const [candidates, setCandidates] = React.useState<TaskDTO[]>([]);
  const [selected, setSelected] = React.useState("");
  React.useEffect(() => {
    api<TaskDTO[]>(`/api/tasks?projectId=${encodeURIComponent(task.projectId)}`)
      .then((rows) =>
        setCandidates(
          rows.filter((r) => r.id !== task.id && r.parentId !== task.id && !task.predecessors.some((p) => p.task.id === r.id)),
        ),
      )
      .catch(() => setCandidates([]));
  }, [task]);

  async function add() {
    if (!selected) return;
    try {
      await api(`/api/tasks/${task.id}/dependencies`, { method: "POST", body: { predecessorId: selected } });
      setSelected("");
      toast.success("Dependency added");
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  async function remove(id: string) {
    try {
      await api(`/api/dependencies/${id}`, { method: "DELETE" });
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  const DepRow = ({ d, kind }: { d: TaskDetailDTO["predecessors"][number]; kind: "pre" | "suc" }) => {
    const conflict = kind === "pre" ? d.task.dueDate >= task.startDate && d.task.status !== "COMPLETED" : task.dueDate >= d.task.startDate && task.status !== "COMPLETED";
    return (
      <li className="flex items-center gap-2 px-3 py-2">
        <button type="button" onClick={() => onOpen(d.task.id)} className="min-w-0 flex-1 truncate text-left text-sm hover:underline">
          {d.task.name}
        </button>
        {conflict ? (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800 dark:bg-amber-950 dark:text-amber-300" title="Dates overlap with the dependency">
            schedule conflict
          </span>
        ) : null}
        <span className="text-[11px] text-muted-foreground">{formatDate(kind === "pre" ? d.task.dueDate : d.task.startDate, "short")}</span>
        <StatusBadge status={d.task.status} />
        {kind === "pre" ? (
          <Button size="icon-xs" variant="ghost" onClick={() => remove(d.id)} aria-label="Remove dependency">
            <X />
          </Button>
        ) : null}
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-xs font-semibold">Blocked by (must finish first)</p>
        {task.predecessors.length ? (
          <ul className="divide-y rounded-lg border">
            {task.predecessors.map((d) => (
              <DepRow key={d.id} d={d} kind="pre" />
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">No predecessors.</p>
        )}
        <div className="flex gap-2">
          <NativeSelect className="h-8 text-xs" value={selected} onChange={(e) => setSelected(e.target.value)} aria-label="Select predecessor">
            <option value="">Select a task in this project…</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.parentName ? `${c.parentName} › ` : ""}
                {c.name}
              </option>
            ))}
          </NativeSelect>
          <Button size="sm" variant="secondary" onClick={add} disabled={!selected}>
            <Plus /> Add
          </Button>
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-semibold">Blocking</p>
        {task.successors.length ? (
          <ul className="divide-y rounded-lg border">
            {task.successors.map((d) => (
              <DepRow key={d.id} d={d} kind="suc" />
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">No tasks depend on this one.</p>
        )}
      </div>
    </div>
  );
}

// ── Recurrence ──────────────────────────────────────────────
function RecurrenceEditor({ task, onChanged }: { task: TaskDetailDTO; onChanged: () => void }) {
  const r = task.recurrence;
  const [frequency, setFrequency] = React.useState<string>(r?.frequency ?? "NONE");
  const [interval, setInterval] = React.useState(r?.interval ?? 1);
  const [days, setDays] = React.useState<number[]>(r?.daysOfWeek ?? []);
  const [ends, setEnds] = React.useState<"never" | "date" | "count">(r?.endDate ? "date" : r?.count ? "count" : "never");
  const [endDate, setEndDate] = React.useState(r?.endDate ?? `${task.dueDate.slice(0, 4)}-12-31`);
  const [count, setCount] = React.useState(r?.count ?? 10);
  const [saving, setSaving] = React.useState(false);

  async function save() {
    setSaving(true);
    try {
      const body =
        frequency === "NONE"
          ? null
          : {
              frequency,
              interval: Math.max(1, Number(interval) || 1),
              daysOfWeek: frequency === "WEEKLY" ? days : [],
              endDate: ends === "date" ? endDate : null,
              count: ends === "count" ? Math.max(1, Number(count) || 1) : null,
            };
      await api(`/api/tasks/${task.id}/recurrence`, { method: "PUT", body });
      toast.success(body ? "Recurrence saved" : "Recurrence removed");
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        When a recurring task is completed, the next occurrence is created automatically. Future occurrences also appear on the calendar.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Prop label="Repeat">
          <NativeSelect className="h-8 text-xs" value={frequency} onChange={(e) => setFrequency(e.target.value)}>
            <option value="NONE">Does not repeat</option>
            {RECURRENCE_FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {RECURRENCE_LABEL[f]}
              </option>
            ))}
          </NativeSelect>
        </Prop>
        {frequency !== "NONE" ? (
          <Prop label="Every">
            <div className="flex items-center gap-2">
              <Input type="number" min={1} max={365} className="h-8 w-20 text-xs" value={interval} onChange={(e) => setInterval(Number(e.target.value))} />
              <span className="text-xs text-muted-foreground">
                {{ DAILY: "day(s)", WEEKLY: "week(s)", MONTHLY: "month(s)", YEARLY: "year(s)" }[frequency]}
              </span>
            </div>
          </Prop>
        ) : null}
      </div>
      {frequency === "WEEKLY" ? (
        <Prop label="On days">
          <div className="flex flex-wrap gap-1">
            {WEEKDAYS_SHORT.map((d, i) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays((xs) => (xs.includes(i) ? xs.filter((x) => x !== i) : [...xs, i]))}
                className={cn(
                  "h-8 w-11 rounded-md border text-xs",
                  days.includes(i) ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
                )}
                aria-pressed={days.includes(i)}
              >
                {d}
              </button>
            ))}
          </div>
        </Prop>
      ) : null}
      {frequency !== "NONE" ? (
        <Prop label="Ends">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <NativeSelect className="h-8 w-32 text-xs" value={ends} onChange={(e) => setEnds(e.target.value as typeof ends)}>
              <option value="never">Never</option>
              <option value="date">On date</option>
              <option value="count">After</option>
            </NativeSelect>
            {ends === "date" ? <Input type="date" className="h-8 w-40 text-xs" value={endDate} onChange={(e) => setEndDate(e.target.value)} /> : null}
            {ends === "count" ? (
              <>
                <Input type="number" min={1} className="h-8 w-20 text-xs" value={count} onChange={(e) => setCount(Number(e.target.value))} />
                <span className="text-muted-foreground">occurrences</span>
              </>
            ) : null}
          </div>
        </Prop>
      ) : null}
      <div className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2 text-xs">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <CalendarClock className="h-3.5 w-3.5" />
          {r ? `Current: ${describeRecurrence(r)} · occurrence #${r.occurrenceIndex}` : "Not recurring"}
        </span>
        <Button size="sm" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : null} Save
        </Button>
      </div>
    </div>
  );
}

// ── Comments ────────────────────────────────────────────────
function Comments({ task, onChanged }: { task: TaskDetailDTO; onChanged: () => void }) {
  const [body, setBody] = React.useState("");
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    try {
      await api(`/api/tasks/${task.id}/comments`, { method: "POST", body: { body: body.trim() } });
      setBody("");
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  async function remove(id: string) {
    try {
      await api(`/api/comments/${id}`, { method: "DELETE" });
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  return (
    <div className="space-y-3">
      {task.comments.length === 0 ? <p className="text-xs text-muted-foreground">No comments yet.</p> : null}
      <ul className="space-y-2">
        {task.comments.map((c) => (
          <li key={c.id} className="group rounded-lg border bg-muted/30 px-3 py-2">
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <span className="font-medium text-foreground">{c.authorName}</span>
              <span>{formatDateTime(c.createdAt)}</span>
              <button type="button" onClick={() => remove(c.id)} className="ml-auto opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label="Delete comment">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1 whitespace-pre-wrap text-sm">{c.body}</p>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="space-y-2">
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write a comment…"
          rows={2}
          maxLength={5000}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) add(e);
          }}
        />
        <div className="flex justify-end">
          <Button size="sm" type="submit" disabled={!body.trim()}>
            Comment
          </Button>
        </div>
      </form>
    </div>
  );
}
