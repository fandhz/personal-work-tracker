"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Loader2, Pin, PinOff, Plus, Search, StickyNote, Trash2 } from "lucide-react";
import { useApp } from "@/components/app-context";
import { RichEditor } from "@/components/notes/rich-editor";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { SampleBadge } from "@/components/badges";
import { api, errorMessage } from "@/lib/client-api";
import { NOTE_TYPES, NOTE_TYPE_LABEL, type NoteTypeValue } from "@/lib/constants";
import { formatDateTime } from "@/lib/dates";
import type { NoteDTO } from "@/lib/types";
import { cn, stripHtml } from "@/lib/utils";

type Patch = Partial<Pick<NoteDTO, "title" | "content" | "type" | "pinned" | "projectId">>;

export function NotesView({ notes: initial, initialId, createNew }: { notes: NoteDTO[]; initialId?: string; createNew?: boolean }) {
  const router = useRouter();
  const { projects, confirm, user } = useApp();
  const [notes, setNotes] = React.useState(initial);
  const [selectedId, setSelectedId] = React.useState<string | null>(initialId ?? initial[0]?.id ?? null);
  const [q, setQ] = React.useState("");
  const [type, setType] = React.useState<string>("");
  const [projectId, setProjectId] = React.useState("");
  const [saveState, setSaveState] = React.useState<"idle" | "saving" | "saved" | "error">("idle");
  const pending = React.useRef<{ id: string; patch: Patch } | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const created = React.useRef(false);

  // keep local list in sync with server data (after router.refresh)
  React.useEffect(() => {
    setNotes((local) => {
      if (!pending.current) return initial;
      // keep unsaved local edits of the pending note
      const p = pending.current;
      return initial.map((n) => (n.id === p.id ? { ...n, ...p.patch } : n));
    });
  }, [initial]);

  const flush = React.useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    setSaveState("saving");
    try {
      const saved = await api<NoteDTO>(`/api/notes/${p.id}`, { method: "PATCH", body: p.patch });
      setNotes((list) => list.map((n) => (n.id === saved.id ? { ...saved, ...(pending.current?.id === saved.id ? pending.current.patch : {}) } : n)));
      setSaveState("saved");
    } catch (e) {
      setSaveState("error");
      toast.error(`Could not save note: ${errorMessage(e)}`);
    }
  }, []);

  // flush on unmount / page hide
  React.useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener("beforeunload", onHide);
    return () => {
      window.removeEventListener("beforeunload", onHide);
      void flush();
    };
  }, [flush]);

  function update(id: string, patch: Patch, immediate = false) {
    setNotes((list) => list.map((n) => (n.id === id ? { ...n, ...patch } : n)));
    if (pending.current && pending.current.id !== id) void flush();
    pending.current = { id, patch: { ...(pending.current?.id === id ? pending.current.patch : {}), ...patch } };
    setSaveState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), immediate ? 0 : 700);
  }

  const createNote = React.useCallback(
    async (defaults: Partial<NoteDTO> = {}) => {
      await flush();
      try {
        const n = await api<NoteDTO>("/api/notes", {
          method: "POST",
          body: { title: "Untitled note", content: "", type: defaults.type ?? "GENERAL", projectId: defaults.projectId ?? null },
        });
        setNotes((list) => [n, ...list]);
        setSelectedId(n.id);
        router.replace(`/notes?id=${n.id}`, { scroll: false });
      } catch (e) {
        toast.error(errorMessage(e));
      }
    },
    [flush, router],
  );

  React.useEffect(() => {
    if (createNew && !created.current) {
      created.current = true;
      void createNote();
    }
  }, [createNew, createNote]);

  async function select(id: string) {
    await flush();
    setSelectedId(id);
    router.replace(`/notes?id=${id}`, { scroll: false });
  }

  async function remove(n: NoteDTO) {
    const ok = await confirm({ title: `Delete “${n.title}”?`, description: "This note will be permanently deleted.", confirmLabel: "Delete", destructive: true });
    if (!ok) return;
    if (pending.current?.id === n.id) pending.current = null;
    try {
      await api(`/api/notes/${n.id}`, { method: "DELETE" });
      const rest = notes.filter((x) => x.id !== n.id);
      setNotes(rest);
      setSelectedId(rest[0]?.id ?? null);
      toast.success("Note deleted");
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const filtered = notes
    .filter((n) => {
      if (type && n.type !== type) return false;
      if (projectId === "none" && n.projectId) return false;
      if (projectId && projectId !== "none" && n.projectId !== projectId) return false;
      if (q) {
        const s = q.toLowerCase();
        if (!n.title.toLowerCase().includes(s) && !stripHtml(n.content).toLowerCase().includes(s)) return false;
      }
      return true;
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));

  const current = notes.find((n) => n.id === selectedId) ?? null;

  return (
    <div className="flex h-[calc(100vh-7.5rem)] min-h-[480px] overflow-hidden rounded-xl border bg-card">
      {/* list */}
      <aside className={cn("flex w-full shrink-0 flex-col border-r md:w-80", current && "hidden md:flex")}>
        <div className="space-y-2 border-b p-3">
          <div className="flex items-center justify-between">
            <h1 className="text-base font-semibold">Notes</h1>
            <Button size="sm" onClick={() => createNote({ type: (type || "GENERAL") as NoteTypeValue, projectId: projectId && projectId !== "none" ? projectId : null })}>
              <Plus /> New
            </Button>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search notes…" className="h-8 pl-8 text-xs" aria-label="Search notes" />
          </div>
          <div className="flex gap-2">
            <NativeSelect value={type} onChange={(e) => setType(e.target.value)} className="h-8 text-xs" aria-label="Type">
              <option value="">All types</option>
              {NOTE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {NOTE_TYPE_LABEL[t]}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect value={projectId} onChange={(e) => setProjectId(e.target.value)} className="h-8 text-xs" aria-label="Project">
              <option value="">All projects</option>
              <option value="none">Unlinked</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <ul className="flex-1 overflow-y-auto scrollbar-thin">
          {filtered.length === 0 ? (
            <li className="p-6 text-center text-xs text-muted-foreground">{notes.length ? "No notes match." : "No notes yet."}</li>
          ) : (
            filtered.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => select(n.id)}
                  className={cn("block w-full border-b px-3 py-2.5 text-left hover:bg-accent/50", n.id === selectedId && "bg-accent")}
                >
                  <span className="flex items-center gap-1.5">
                    {n.pinned ? <Pin className="h-3 w-3 shrink-0 text-primary" /> : null}
                    <span className="truncate text-sm font-medium">{n.title || "Untitled"}</span>
                  </span>
                  <span className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{stripHtml(n.content).slice(0, 160) || "Empty note"}</span>
                  <span className="mt-1 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    <span className="rounded bg-muted px-1 py-px font-medium">{NOTE_TYPE_LABEL[n.type]}</span>
                    {n.projectName ? <span className="truncate">{n.projectName}</span> : null}
                    <span className="ml-auto shrink-0">{formatDateTime(n.updatedAt, user.timezone)}</span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </aside>

      {/* editor */}
      <section className={cn("min-w-0 flex-1 flex-col", current ? "flex" : "hidden md:flex")}>
        {current ? (
          <>
            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2">
              <button type="button" className="text-xs text-muted-foreground hover:underline md:hidden" onClick={() => setSelectedId(null)}>
                ← All notes
              </button>
              <NativeSelect
                value={current.type}
                onChange={(e) => update(current.id, { type: e.target.value as NoteTypeValue }, true)}
                className="h-8 w-auto text-xs"
                aria-label="Note type"
              >
                {NOTE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {NOTE_TYPE_LABEL[t]}
                  </option>
                ))}
              </NativeSelect>
              <NativeSelect
                value={current.projectId ?? ""}
                onChange={(e) => update(current.id, { projectId: e.target.value || null }, true)}
                className="h-8 w-auto max-w-52 text-xs"
                aria-label="Linked project"
              >
                <option value="">No project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
              {current.taskName ? <span className="text-xs text-muted-foreground">Task: {current.taskName}</span> : null}
              {current.isSample ? <SampleBadge /> : null}
              <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground" aria-live="polite">
                {saveState === "saving" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…
                  </>
                ) : saveState === "saved" ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Saved
                  </>
                ) : saveState === "error" ? (
                  <button type="button" className="text-red-600 hover:underline" onClick={() => update(current.id, { content: current.content }, true)}>
                    Save failed — retry
                  </button>
                ) : null}
              </span>
              <Button
                size="icon-sm"
                variant="ghost"
                onClick={() => update(current.id, { pinned: !current.pinned }, true)}
                aria-label={current.pinned ? "Unpin" : "Pin"}
                title={current.pinned ? "Unpin" : "Pin to top"}
              >
                {current.pinned ? <PinOff /> : <Pin />}
              </Button>
              <Button size="icon-sm" variant="ghost" onClick={() => remove(current)} aria-label="Delete note" title="Delete note">
                <Trash2 />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5 scrollbar-thin">
              <input
                value={current.title}
                onChange={(e) => update(current.id, { title: e.target.value })}
                onBlur={() => {
                  if (!current.title.trim()) update(current.id, { title: "Untitled note" }, true);
                }}
                className="mb-1 w-full bg-transparent text-2xl font-semibold outline-none placeholder:text-muted-foreground"
                placeholder="Title"
                aria-label="Note title"
                maxLength={300}
              />
              <p className="mb-4 text-xs text-muted-foreground">
                Created {formatDateTime(current.createdAt, user.timezone)} · updated {formatDateTime(current.updatedAt, user.timezone)}
                {current.projectId ? (
                  <>
                    {" · "}
                    <Link href={`/projects/${current.projectId}?tab=notes`} className="hover:underline">
                      open project
                    </Link>
                  </>
                ) : null}
              </p>
              <RichEditor
                key={current.id}
                value={current.content}
                onChange={(html) => update(current.id, { content: html })}
                placeholder="Write meeting notes, ideas, decisions, follow-ups, links…"
                minHeight={360}
              />
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyState
              icon={<StickyNote className="h-8 w-8" />}
              title="No note selected"
              description="Pick a note from the list or create a new one."
              action={
                <Button onClick={() => createNote()}>
                  <Plus /> New note
                </Button>
              }
            />
          </div>
        )}
      </section>
    </div>
  );
}
