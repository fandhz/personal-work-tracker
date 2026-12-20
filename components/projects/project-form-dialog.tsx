"use client";

import * as React from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { useApp } from "../app-context";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Field, Input, NativeSelect, Textarea } from "../ui/input";
import { Switch } from "../ui/misc";
import { api, errorMessage } from "@/lib/client-api";
import { COLOR_SWATCHES, PRIORITIES, PRIORITY_LABEL, PROJECT_STATUSES, STATUS_LABEL } from "@/lib/constants";
import type { ProjectDTO } from "@/lib/types";
import { cn } from "@/lib/utils";
import { addDays } from "@/lib/dates";

interface FormState {
  name: string;
  code: string;
  categoryId: string;
  description: string;
  startDate: string;
  endDate: string;
  priority: string;
  status: string;
  autoProgress: boolean;
  progress: number;
  expectedOutcome: string;
  budget: string;
  notes: string;
  color: string;
}

export function ProjectFormDialog({
  open,
  project,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  project?: ProjectDTO;
  onOpenChange: (open: boolean) => void;
  onSaved: (id: string, created: boolean) => void;
}) {
  const { categories, today, user } = useApp();
  const [saving, setSaving] = React.useState(false);
  const [form, setForm] = React.useState<FormState | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const yearStart = `${user.timelineYear}-01-01`;
    const start = today >= yearStart ? today : yearStart;
    setForm(
      project
        ? {
            name: project.name,
            code: project.code,
            categoryId: project.categoryId ?? "",
            description: project.description ?? "",
            startDate: project.startDate,
            endDate: project.endDate,
            priority: project.priority,
            status: project.status,
            autoProgress: project.autoProgress,
            progress: project.progress,
            expectedOutcome: project.expectedOutcome ?? "",
            budget: project.budget === null ? "" : String(project.budget),
            notes: project.notes ?? "",
            color: project.customColor ?? "",
          }
        : {
            name: "",
            code: "",
            categoryId: categories[0]?.id ?? "",
            description: "",
            startDate: start,
            endDate: addDays(start, 30),
            priority: "MEDIUM",
            status: "NOT_STARTED",
            autoProgress: true,
            progress: 0,
            expectedOutcome: "",
            budget: "",
            notes: "",
            color: "",
          },
    );
  }, [open, project, categories, today, user.timelineYear]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (form.endDate < form.startDate) {
      toast.error("End date must be on or after start date");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        code: form.code.trim() || undefined,
        categoryId: form.categoryId || null,
        description: form.description,
        startDate: form.startDate,
        endDate: form.endDate,
        priority: form.priority,
        status: form.status,
        autoProgress: form.autoProgress,
        progress: Number(form.progress),
        expectedOutcome: form.expectedOutcome,
        budget: form.budget === "" ? null : Number(form.budget),
        notes: form.notes,
        color: form.color || null,
      };
      if (project) {
        await api(`/api/projects/${project.id}`, { method: "PATCH", body: payload });
        toast.success("Project updated");
        onSaved(project.id, false);
      } else {
        const created = await api<ProjectDTO>("/api/projects", { method: "POST", body: payload });
        toast.success(`Project ${created.code} created`);
        onSaved(created.id, true);
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const categoryColor = categories.find((c) => c.id === form?.categoryId)?.color;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide>
        <DialogHeader>
          <DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle>
          <DialogDescription>
            {project ? `${project.code} · last updated ${new Date(project.updatedAt).toLocaleString()}` : "Plan a project on your 2027 timeline."}
          </DialogDescription>
        </DialogHeader>
        {form ? (
          <form onSubmit={submit} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
              <Field label="Project name" htmlFor="p-name">
                <Input id="p-name" value={form.name} onChange={(e) => set("name", e.target.value)} required maxLength={200} autoFocus />
              </Field>
              <Field label="Project code" htmlFor="p-code" hint={project ? undefined : "Auto if empty"}>
                <Input
                  id="p-code"
                  value={form.code}
                  onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
                  maxLength={32}
                  placeholder="e.g. WEB-27"
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Category" htmlFor="p-cat">
                <NativeSelect id="p-cat" value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
                  <option value="">No category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Priority" htmlFor="p-prio">
                <NativeSelect id="p-prio" value={form.priority} onChange={(e) => set("priority", e.target.value)}>
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_LABEL[p]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Status" htmlFor="p-status">
                <NativeSelect id="p-status" value={form.status} onChange={(e) => set("status", e.target.value)}>
                  {PROJECT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Start date" htmlFor="p-start">
                <Input id="p-start" type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} required />
              </Field>
              <Field label="End date" htmlFor="p-end">
                <Input id="p-end" type="date" value={form.endDate} min={form.startDate} onChange={(e) => set("endDate", e.target.value)} required />
              </Field>
            </div>
            <Field label="Description" htmlFor="p-desc">
              <Textarea id="p-desc" value={form.description} onChange={(e) => set("description", e.target.value)} rows={2} />
            </Field>
            <Field label="Expected outcome" htmlFor="p-outcome">
              <Textarea id="p-outcome" value={form.expectedOutcome} onChange={(e) => set("expectedOutcome", e.target.value)} rows={2} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium">Automatic progress</p>
                    <p className="text-[11px] text-muted-foreground">Calculated from tasks</p>
                  </div>
                  <Switch checked={form.autoProgress} onCheckedChange={(v) => set("autoProgress", v)} aria-label="Automatic progress" />
                </div>
                {!form.autoProgress ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={form.progress}
                      onChange={(e) => set("progress", Number(e.target.value))}
                      className="flex-1 accent-primary"
                      aria-label="Progress"
                    />
                    <span className="w-10 text-right text-xs tabular-nums">{form.progress}%</span>
                  </div>
                ) : null}
              </div>
              <Field label="Budget (optional)" htmlFor="p-budget">
                <Input
                  id="p-budget"
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.budget}
                  onChange={(e) => set("budget", e.target.value)}
                  placeholder="0.00"
                />
              </Field>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Timeline color</p>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => set("color", "")}
                  className={cn(
                    "flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs",
                    !form.color && "ring-2 ring-ring ring-offset-1 ring-offset-background",
                  )}
                >
                  <span className="h-3 w-3 rounded-full" style={{ background: categoryColor ?? "#6366f1" }} />
                  Category color
                </button>
                {COLOR_SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${c}`}
                    onClick={() => set("color", c)}
                    className={cn(
                      "h-7 w-7 rounded-md border",
                      form.color === c && "ring-2 ring-ring ring-offset-1 ring-offset-background",
                    )}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
            <Field label="Notes" htmlFor="p-notes">
              <Textarea id="p-notes" value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={3} />
            </Field>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : null}
                {project ? "Save changes" : "Create project"}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
