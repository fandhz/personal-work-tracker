"use client";

import * as React from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { useApp } from "../app-context";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Field, Input, NativeSelect, Textarea } from "../ui/input";
import { api, errorMessage } from "@/lib/client-api";
import { PRIORITIES, PRIORITY_LABEL, STATUS_LABEL, TASK_STATUSES } from "@/lib/constants";
import type { TaskDTO } from "@/lib/types";
import { addDays, maxDate, minDate } from "@/lib/dates";
import { TagPicker } from "./tag-picker";

export interface TaskFormDefaults {
  projectId?: string;
  parentId?: string;
  startDate?: string;
  dueDate?: string;
  openAfterCreate?: boolean;
}

export function TaskFormDialog({
  open,
  defaults,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  defaults?: TaskFormDefaults;
  onOpenChange: (open: boolean) => void;
  onCreated: (id: string) => void;
}) {
  const { projects, today } = useApp();
  const [saving, setSaving] = React.useState(false);
  const [parents, setParents] = React.useState<TaskDTO[]>([]);
  const [form, setForm] = React.useState({
    projectId: "",
    parentId: "",
    name: "",
    description: "",
    startDate: today,
    dueDate: today,
    priority: "MEDIUM",
    status: "NOT_STARTED",
    estimatedHours: "",
    reminderDaysBefore: "",
    tagIds: [] as string[],
  });

  React.useEffect(() => {
    if (!open) return;
    const projectId = defaults?.projectId ?? projects[0]?.id ?? "";
    const p = projects.find((x) => x.id === projectId);
    let start = defaults?.startDate ?? today;
    if (!defaults?.startDate && p) start = minDate(maxDate(today, p.startDate), p.endDate);
    const due = defaults?.dueDate ?? (p ? minDate(addDays(start, 6), maxDate(p.endDate, start)) : addDays(start, 6));
    setForm({
      projectId,
      parentId: defaults?.parentId ?? "",
      name: "",
      description: "",
      startDate: start,
      dueDate: due < start ? start : due,
      priority: "MEDIUM",
      status: "NOT_STARTED",
      estimatedHours: "",
      reminderDaysBefore: "",
      tagIds: [],
    });
  }, [open, defaults, projects, today]);

  React.useEffect(() => {
    if (!open || !form.projectId) {
      setParents([]);
      return;
    }
    let cancelled = false;
    api<TaskDTO[]>(`/api/tasks?projectId=${encodeURIComponent(form.projectId)}&topLevel=true`)
      .then((rows) => !cancelled && setParents(rows))
      .catch(() => !cancelled && setParents([]));
    return () => {
      cancelled = true;
    };
  }, [open, form.projectId]);

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.projectId) {
      toast.error("Create a project first");
      return;
    }
    if (form.dueDate < form.startDate) {
      toast.error("Due date must be on or after start date");
      return;
    }
    setSaving(true);
    try {
      const created = await api<TaskDTO>("/api/tasks", {
        method: "POST",
        body: {
          projectId: form.projectId,
          parentId: form.parentId || null,
          name: form.name,
          description: form.description,
          startDate: form.startDate,
          dueDate: form.dueDate,
          priority: form.priority,
          status: form.status,
          estimatedHours: form.estimatedHours === "" ? null : Number(form.estimatedHours),
          reminderDaysBefore: form.reminderDaysBefore === "" ? null : Number(form.reminderDaysBefore),
          tagIds: form.tagIds,
        },
      });
      toast.success(form.parentId ? "Subtask created" : "Task created");
      onOpenChange(false);
      onCreated(created.id);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide>
        <DialogHeader>
          <DialogTitle>{form.parentId ? "New subtask" : "New task"}</DialogTitle>
          <DialogDescription>Tasks appear under their project on the master timeline and calendar.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Field label="Task name" htmlFor="t-name">
            <Input id="t-name" value={form.name} onChange={(e) => set("name", e.target.value)} required maxLength={300} autoFocus />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Project" htmlFor="t-project">
              <NativeSelect
                id="t-project"
                value={form.projectId}
                onChange={(e) => setForm((f) => ({ ...f, projectId: e.target.value, parentId: "" }))}
                required
              >
                {projects.length === 0 ? <option value="">No projects yet</option> : null}
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Parent task (makes it a subtask)" htmlFor="t-parent">
              <NativeSelect id="t-parent" value={form.parentId} onChange={(e) => set("parentId", e.target.value)}>
                <option value="">— None (top-level task) —</option>
                {parents.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Start date" htmlFor="t-start">
              <Input id="t-start" type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} required />
            </Field>
            <Field label="Due date" htmlFor="t-due">
              <Input id="t-due" type="date" value={form.dueDate} min={form.startDate} onChange={(e) => set("dueDate", e.target.value)} required />
            </Field>
            <Field label="Priority" htmlFor="t-prio">
              <NativeSelect id="t-prio" value={form.priority} onChange={(e) => set("priority", e.target.value)}>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABEL[p]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Status" htmlFor="t-status">
              <NativeSelect id="t-status" value={form.status} onChange={(e) => set("status", e.target.value)}>
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Estimated duration (hours)" htmlFor="t-est">
              <Input id="t-est" type="number" min={0} step="0.5" value={form.estimatedHours} onChange={(e) => set("estimatedHours", e.target.value)} />
            </Field>
            <Field label="Deadline reminder (days before)" htmlFor="t-rem">
              <Input id="t-rem" type="number" min={0} max={365} value={form.reminderDaysBefore} onChange={(e) => set("reminderDaysBefore", e.target.value)} placeholder="Default" />
            </Field>
          </div>
          <Field label="Description" htmlFor="t-desc">
            <Textarea id="t-desc" value={form.description} onChange={(e) => set("description", e.target.value)} rows={3} />
          </Field>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Tags</p>
            <TagPicker value={form.tagIds} onChange={(v) => set("tagIds", v)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : null}
              Create {form.parentId ? "subtask" : "task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
