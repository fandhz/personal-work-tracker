"use client";

import * as React from "react";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { useApp } from "../app-context";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Field, Input, NativeSelect, Textarea } from "../ui/input";
import { api, errorMessage } from "@/lib/client-api";
import { MILESTONE_STATUSES, MILESTONE_STATUS_LABEL } from "@/lib/constants";
import type { MilestoneDTO } from "@/lib/types";

export interface MilestoneFormDefaults {
  projectId?: string;
  targetDate?: string;
}

export function MilestoneFormDialog({
  open,
  milestone,
  defaults,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  milestone?: MilestoneDTO;
  defaults?: MilestoneFormDefaults;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { projects, today, confirm } = useApp();
  const [saving, setSaving] = React.useState(false);
  const [form, setForm] = React.useState({
    projectId: "",
    name: "",
    targetDate: today,
    status: "PENDING",
    completionDate: "",
    description: "",
    notes: "",
  });

  React.useEffect(() => {
    if (!open) return;
    if (milestone) {
      setForm({
        projectId: milestone.projectId,
        name: milestone.name,
        targetDate: milestone.targetDate,
        status: milestone.status,
        completionDate: milestone.completionDate ?? "",
        description: milestone.description ?? "",
        notes: milestone.notes ?? "",
      });
    } else {
      const projectId = defaults?.projectId ?? projects[0]?.id ?? "";
      const p = projects.find((x) => x.id === projectId);
      setForm({
        projectId,
        name: "",
        targetDate: defaults?.targetDate ?? p?.endDate ?? today,
        status: "PENDING",
        completionDate: "",
        description: "",
        notes: "",
      });
    }
  }, [open, milestone, defaults, projects, today]);

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.projectId) {
      toast.error("Create a project first");
      return;
    }
    setSaving(true);
    try {
      const body = {
        projectId: form.projectId,
        name: form.name,
        targetDate: form.targetDate,
        status: form.status,
        completionDate: form.completionDate || null,
        description: form.description,
        notes: form.notes,
      };
      if (milestone) await api(`/api/milestones/${milestone.id}`, { method: "PATCH", body });
      else await api("/api/milestones", { method: "POST", body });
      toast.success(milestone ? "Milestone updated" : "Milestone created");
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!milestone) return;
    const ok = await confirm({ title: `Delete milestone “${milestone.name}”?`, destructive: true, confirmLabel: "Delete" });
    if (!ok) return;
    try {
      await api(`/api/milestones/${milestone.id}`, { method: "DELETE" });
      toast.success("Milestone deleted");
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{milestone ? "Edit milestone" : "New milestone"}</DialogTitle>
          <DialogDescription>Milestones appear as diamonds on the master timeline.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Field label="Milestone name" htmlFor="m-name">
            <Input id="m-name" value={form.name} onChange={(e) => set("name", e.target.value)} required maxLength={200} autoFocus />
          </Field>
          <Field label="Related project" htmlFor="m-project">
            <NativeSelect id="m-project" value={form.projectId} onChange={(e) => set("projectId", e.target.value)} required>
              {projects.length === 0 ? <option value="">No projects yet</option> : null}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Target date" htmlFor="m-target">
              <Input id="m-target" type="date" value={form.targetDate} onChange={(e) => set("targetDate", e.target.value)} required />
            </Field>
            <Field label="Status" htmlFor="m-status">
              <NativeSelect id="m-status" value={form.status} onChange={(e) => set("status", e.target.value)}>
                {MILESTONE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {MILESTONE_STATUS_LABEL[s]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Completion date" htmlFor="m-done">
              <Input id="m-done" type="date" value={form.completionDate} onChange={(e) => set("completionDate", e.target.value)} />
            </Field>
          </div>
          <Field label="Description" htmlFor="m-desc">
            <Textarea id="m-desc" value={form.description} onChange={(e) => set("description", e.target.value)} rows={2} />
          </Field>
          <Field label="Notes" htmlFor="m-notes">
            <Textarea id="m-notes" value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={3} />
          </Field>
          <DialogFooter className="sm:justify-between">
            {milestone ? (
              <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={remove}>
                <Trash2 /> Delete
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : null}
                {milestone ? "Save" : "Create milestone"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
