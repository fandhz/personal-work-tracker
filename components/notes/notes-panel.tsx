"use client";

import * as React from "react";
import { NotebookPen, Pin, Plus } from "lucide-react";
import { Button } from "../ui/button";
import { EmptyState } from "../ui/card";
import { NoteEditorDialog } from "./note-editor-dialog";
import { NOTE_TYPE_LABEL } from "@/lib/constants";
import type { NoteDTO } from "@/lib/types";
import { stripHtml } from "@/lib/utils";
import { formatDateTime } from "@/lib/dates";
import { SampleBadge } from "../badges";

export function NotesPanel({
  notes,
  projectId,
  taskId,
  onChanged,
}: {
  notes: NoteDTO[];
  projectId?: string | null;
  taskId?: string | null;
  onChanged: () => void;
}) {
  const [editing, setEditing] = React.useState<{ open: boolean; note: NoteDTO | null }>({ open: false, note: null });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">Meeting notes, ideas, decisions, follow-ups and references.</p>
        <Button size="sm" variant="outline" onClick={() => setEditing({ open: true, note: null })}>
          <Plus /> Add note
        </Button>
      </div>
      {notes.length === 0 ? (
        <EmptyState icon={<NotebookPen />} title="No notes yet" description="Document decisions and context for this work." />
      ) : (
        <ul className="space-y-2">
          {notes.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => setEditing({ open: true, note: n })}
                className="w-full rounded-lg border p-3 text-left transition hover:bg-accent/50"
              >
                <div className="flex items-center gap-2">
                  {n.pinned ? <Pin className="h-3.5 w-3.5 text-primary" /> : null}
                  <span className="truncate text-sm font-medium">{n.title}</span>
                  {n.isSample ? <SampleBadge /> : null}
                  <span className="ml-auto shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                    {NOTE_TYPE_LABEL[n.type]}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{stripHtml(n.content) || "Empty note"}</p>
                <p className="mt-1 text-[10px] text-muted-foreground">Updated {formatDateTime(n.updatedAt)}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
      <NoteEditorDialog
        open={editing.open}
        note={editing.note}
        projectId={projectId}
        taskId={taskId}
        onOpenChange={(open) => setEditing((s) => ({ ...s, open }))}
        onSaved={onChanged}
      />
    </div>
  );
}
