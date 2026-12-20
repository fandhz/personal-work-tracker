"use client";

import * as React from "react";
import { toast } from "sonner";
import { ExternalLink, FileText, Link2, Loader2, Paperclip, Trash2, Upload } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { EmptyState } from "../ui/card";
import { useApp } from "../app-context";
import { api, errorMessage } from "@/lib/client-api";
import type { AttachmentDTO } from "@/lib/types";
import { formatBytes } from "@/lib/utils";
import { formatDateTime } from "@/lib/dates";

export function AttachmentsPanel({
  attachments,
  projectId,
  taskId,
  onChanged,
}: {
  attachments: AttachmentDTO[];
  projectId?: string;
  taskId?: string;
  onChanged: () => void;
}) {
  const { confirm } = useApp();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = React.useState(false);
  const [linkName, setLinkName] = React.useState("");
  const [linkUrl, setLinkUrl] = React.useState("");

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        if (taskId) fd.append("taskId", taskId);
        else if (projectId) fd.append("projectId", projectId);
        const res = await fetch("/api/attachments", { method: "POST", body: fd, credentials: "same-origin" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? `Upload failed (${res.status})`);
      }
      toast.success(files.length > 1 ? `${files.length} files uploaded` : "File uploaded");
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function addLink(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/attachments", {
        method: "POST",
        body: { name: linkName || linkUrl, url: linkUrl, projectId: taskId ? null : projectId, taskId: taskId ?? null },
      });
      setLinkName("");
      setLinkUrl("");
      toast.success("Link added");
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function remove(a: AttachmentDTO) {
    if (!(await confirm({ title: `Remove “${a.name}”?`, destructive: true, confirmLabel: "Remove" }))) return;
    try {
      await api(`/api/attachments/${a.id}`, { method: "DELETE" });
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
        <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
          {uploading ? <Loader2 className="animate-spin" /> : <Upload />} Upload file
        </Button>
        <form onSubmit={addLink} className="flex min-w-0 flex-1 items-center gap-1.5">
          <Input className="h-8 w-28 text-xs" placeholder="Name" value={linkName} onChange={(e) => setLinkName(e.target.value)} />
          <Input
            className="h-8 min-w-0 flex-1 text-xs"
            type="url"
            required
            placeholder="https://…"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
          />
          <Button size="sm" type="submit" variant="secondary">
            <Link2 /> Add
          </Button>
        </form>
      </div>
      {attachments.length === 0 ? (
        <EmptyState icon={<Paperclip />} title="No attachments" description="Upload documents or save links & references." />
      ) : (
        <ul className="divide-y rounded-lg border">
          {attachments.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-3 py-2">
              {a.kind === "LINK" ? (
                <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
              ) : (
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
              )}
              <div className="min-w-0 flex-1">
                <a
                  href={a.url ?? "#"}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="block truncate text-sm hover:underline"
                >
                  {a.name}
                </a>
                <p className="truncate text-[11px] text-muted-foreground">
                  {a.kind === "LINK" ? a.url : `${formatBytes(a.size)} · ${formatDateTime(a.createdAt)}`}
                </p>
              </div>
              <a href={a.url ?? "#"} target="_blank" rel="noopener noreferrer nofollow" className="text-muted-foreground hover:text-foreground" aria-label="Open">
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <Button size="icon-xs" variant="ghost" onClick={() => remove(a)} aria-label="Remove attachment">
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
