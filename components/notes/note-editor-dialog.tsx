"use client";

import * as React from "react";
import { toast } from "sonner";
import { Loader2, Pin, Trash2 } from "lucide-react";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Field, Input, NativeSelect } from "../ui/input";
import { Switch } from "../ui/misc";
import { RichEditor } from "./rich-editor";
import { useApp } from "../app-context";
import { api, errorMessage } from "@/lib/client-api";
import { NOTE_TYPES, NOTE_TYPE_LABEL, type NoteTypeValue } from "@/lib/constants";
import type { NoteDTO } from "@/lib/types";

export function NoteEditorDialog({
  open,
  note,
  projectId,
  taskId,
  defaultType = "GENERAL",
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  note?: NoteDTO | null;
  projectId?: string | null;
  taskId?: string | null;
  defaultType?: NoteTypeValue;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}) {
  const { confirm } = useApp();
  const [title, setTitle] = React.useState("");
  const [type, setType] = React.useState<NoteTypeValue>(defaultType);
  const [pinned, setPinned] = React.useState(false);
  const [content, setContent] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setTitle(note?.title ?? "");
    setType(note?.type ?? defaultType);
    setPinned(note?.pinned ?? false);
    setContent(note?.content ?? "");
  }, [open, note, defaultType]);

  async function save() {
    if (!title.trim()) {
      toast.error("Title is required");
      return;
    }
    setSaving(true);
    try {
      if (note) await api(`/api/notes/${note.id}`, { method: "PATCH", body: { title, type, pinned, content } });
      else await api("/api/notes", { method: "POST", body: { title, type, pinned, content, projectId: projectId ?? null, taskId: taskId ?? null } });
      toast.success("Note saved");
      onSaved();
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!note) return;
    if (!(await confirm({ title: `Delete note “${note.title}”?`, destructive: true, confirmLabel: "Delete" }))) return;
    try {
      await api(`/api/notes/${note.id}`, { method: "DELETE" });
      toast.success("Note deleted");
      onSaved();
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide>
        <DialogHeader>
          <DialogTitle>{note ? "Edit note" : "New note"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_190px]">
            <Field label="Title" htmlFor="n-title">
              <Input id="n-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} autoFocus />
            </Field>
            <Field label="Type" htmlFor="n-type">
              <NativeSelect id="n-type" value={type} onChange={(e) => setType(e.target.value as NoteTypeValue)}>
                {NOTE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {NOTE_TYPE_LABEL[t]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <RichEditor value={content} onChange={setContent} minHeight={220} />
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Switch checked={pinned} onCheckedChange={setPinned} /> <Pin className="h-3.5 w-3.5" /> Pin to top
          </label>
        </div>
        <DialogFooter className="sm:justify-between">
          {note ? (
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
            <Button onClick={save} disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : null} Save note
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
