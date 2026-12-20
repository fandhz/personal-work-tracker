"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { CornerDownLeft, Flag, FolderKanban, ListChecks, Loader2, NotebookPen, Search } from "lucide-react";
import { useApp } from "../app-context";
import { NAV_ITEMS } from "./sidebar";
import { api } from "@/lib/client-api";
import { NOTE_TYPE_LABEL, STATUS_LABEL, type NoteTypeValue, type TaskStatusValue, type ProjectStatusValue } from "@/lib/constants";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

interface SearchResult {
  projects: { id: string; name: string; code: string; status: ProjectStatusValue; archived: boolean }[];
  tasks: { id: string; name: string; status: TaskStatusValue; dueDate: string; isSubtask: boolean; parentName: string | null; projectName: string }[];
  milestones: { id: string; name: string; targetDate: string; projectId: string; projectName: string }[];
  notes: { id: string; title: string; type: NoteTypeValue; projectName: string | null; snippet: string }[];
}

interface Item {
  key: string;
  group: string;
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  run: () => void;
}

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const { openTask } = useApp();
  const [q, setQ] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [res, setRes] = React.useState<SearchResult | null>(null);
  const [active, setActive] = React.useState(0);

  React.useEffect(() => {
    if (!open) {
      setQ("");
      setRes(null);
      setActive(0);
    }
  }, [open]);

  React.useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setRes(null);
      return;
    }
    setLoading(true);
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      api<SearchResult>(`/api/search?q=${encodeURIComponent(term)}`)
        .then((r) => {
          if (!ctrl.signal.aborted) {
            setRes(r);
            setActive(0);
          }
        })
        .catch(() => undefined)
        .finally(() => !ctrl.signal.aborted && setLoading(false));
    }, 180);
    return () => {
      ctrl.abort();
      clearTimeout(t);
    };
  }, [q]);

  const close = () => onOpenChange(false);
  const go = (href: string) => {
    close();
    router.push(href);
  };

  const items: Item[] = React.useMemo(() => {
    if (!res) {
      return NAV_ITEMS.filter((n) => !q || n.label.toLowerCase().includes(q.toLowerCase())).map((n) => ({
        key: `nav-${n.href}`,
        group: "Go to",
        icon: <n.icon />,
        title: n.label,
        run: () => go(n.href),
      }));
    }
    return [
      ...res.projects.map((p) => ({
        key: `p-${p.id}`,
        group: "Projects",
        icon: <FolderKanban />,
        title: p.name,
        subtitle: `${p.code} · ${STATUS_LABEL[p.status]}${p.archived ? " · archived" : ""}`,
        run: () => go(`/projects/${p.id}`),
      })),
      ...res.tasks.map((t) => ({
        key: `t-${t.id}`,
        group: "Tasks & subtasks",
        icon: <ListChecks />,
        title: t.name,
        subtitle: `${t.projectName}${t.isSubtask ? ` › ${t.parentName}` : ""} · due ${formatDate(t.dueDate)} · ${STATUS_LABEL[t.status]}`,
        run: () => {
          close();
          openTask(t.id);
        },
      })),
      ...res.milestones.map((m) => ({
        key: `m-${m.id}`,
        group: "Milestones",
        icon: <Flag />,
        title: m.name,
        subtitle: `${m.projectName} · ${formatDate(m.targetDate)}`,
        run: () => go(`/milestones?focus=${m.id}`),
      })),
      ...res.notes.map((n) => ({
        key: `n-${n.id}`,
        group: "Notes",
        icon: <NotebookPen />,
        title: n.title,
        subtitle: `${NOTE_TYPE_LABEL[n.type]}${n.projectName ? ` · ${n.projectName}` : ""} — ${n.snippet}`,
        run: () => go(`/notes?id=${n.id}`),
      })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [res, q]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(items.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      items[active]?.run();
    }
  }

  let lastGroup = "";
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 animate-fade-in" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[12vh] z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border bg-popover shadow-2xl animate-zoom-in"
          onKeyDown={onKeyDown}
        >
          <DialogPrimitive.Title className="sr-only">Search</DialogPrimitive.Title>
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search projects, tasks, subtasks, milestones, notes…"
              className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              aria-label="Search"
            />
            {loading ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
          </div>
          <div className="max-h-[55vh] overflow-y-auto p-1.5 scrollbar-thin">
            {items.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-muted-foreground">{q.trim().length < 2 ? "Type at least 2 characters" : "No results"}</p>
            ) : (
              items.map((it, i) => {
                const header = it.group !== lastGroup ? it.group : null;
                lastGroup = it.group;
                return (
                  <React.Fragment key={it.key}>
                    {header ? <p className="px-2 pb-1 pt-2 text-[11px] font-medium text-muted-foreground">{header}</p> : null}
                    <button
                      type="button"
                      onMouseMove={() => setActive(i)}
                      onClick={it.run}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
                        i === active && "bg-accent",
                      )}
                    >
                      {it.icon}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{it.title}</span>
                        {it.subtitle ? <span className="block truncate text-[11px] text-muted-foreground">{it.subtitle}</span> : null}
                      </span>
                      {i === active ? <CornerDownLeft /> : null}
                    </button>
                  </React.Fragment>
                );
              })
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
