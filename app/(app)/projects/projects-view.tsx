"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Archive,
  ArchiveRestore,
  CircleAlert,
  Copy,
  FolderKanban,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/app-context";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { ProgressBar, Segmented } from "@/components/ui/misc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ColorDot, PriorityBadge, SampleBadge, StatusBadge } from "@/components/badges";
import { api, errorMessage } from "@/lib/client-api";
import { PRIORITIES, PRIORITY_LABEL, PRIORITY_RANK, PROJECT_STATUSES, STATUS_LABEL } from "@/lib/constants";
import { formatRange, quarterOf, yearOf } from "@/lib/dates";
import type { CategoryDTO, ProjectDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

type SortKey = "start" | "end" | "name" | "priority" | "progress" | "created" | "updated";

export function ProjectsView({ projects, categories }: { projects: ProjectDTO[]; categories: CategoryDTO[] }) {
  const router = useRouter();
  const { newProject, editProject, confirm, today } = useApp();
  const [q, setQ] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [priority, setPriority] = React.useState("");
  const [quarter, setQuarter] = React.useState("");
  const [scope, setScope] = React.useState<"active" | "archived" | "all">("active");
  const [sort, setSort] = React.useState<SortKey>("start");
  const [layout, setLayout] = React.useState<"grid" | "list">("grid");

  React.useEffect(() => {
    const v = localStorage.getItem("pwt:projects-layout");
    if (v === "grid" || v === "list") setLayout(v);
  }, []);

  const filtered = React.useMemo(() => {
    const s = q.trim().toLowerCase();
    const out = projects.filter((p) => {
      if (scope === "active" && p.archived) return false;
      if (scope === "archived" && !p.archived) return false;
      if (s && !`${p.name} ${p.code} ${p.description ?? ""}`.toLowerCase().includes(s)) return false;
      if (category && (category === "none" ? p.categoryId : p.categoryId !== category)) return false;
      if (status && p.status !== status) return false;
      if (priority && p.priority !== priority) return false;
      if (quarter) {
        const [yy, qq] = quarter.split("-Q").map(Number);
        // project overlaps the quarter
        const qs = `${yy}-${String((qq! - 1) * 3 + 1).padStart(2, "0")}-01`;
        const qe = new Date(Date.UTC(yy!, qq! * 3, 0)).toISOString().slice(0, 10);
        if (!(p.startDate <= qe && p.endDate >= qs)) return false;
      }
      return true;
    });
    const cmp: Record<SortKey, (a: ProjectDTO, b: ProjectDTO) => number> = {
      start: (a, b) => a.startDate.localeCompare(b.startDate),
      end: (a, b) => a.endDate.localeCompare(b.endDate),
      name: (a, b) => a.name.localeCompare(b.name),
      priority: (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority],
      progress: (a, b) => b.progress - a.progress,
      created: (a, b) => b.createdAt.localeCompare(a.createdAt),
      updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
    };
    return out.sort((a, b) => cmp[sort](a, b) || a.name.localeCompare(b.name));
  }, [projects, q, category, status, priority, quarter, scope, sort]);

  const years = React.useMemo(() => {
    const ys = new Set<number>();
    projects.forEach((p) => {
      for (let y = yearOf(p.startDate); y <= yearOf(p.endDate); y++) ys.add(y);
    });
    return [...ys].sort();
  }, [projects]);

  const archivedCount = projects.filter((p) => p.archived).length;
  const filtersOn = !!(q || category || status || priority || quarter);

  async function duplicate(p: ProjectDTO) {
    try {
      const res = await api<{ id: string }>(`/api/projects/${p.id}/duplicate`, { method: "POST" });
      toast.success(`Duplicated “${p.name}”`);
      router.push(`/projects/${res.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }
  async function archive(p: ProjectDTO) {
    try {
      await api(`/api/projects/${p.id}/archive`, { method: "POST", body: { archived: !p.archived } });
      toast.success(p.archived ? "Project restored" : "Project archived");
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }
  async function remove(p: ProjectDTO) {
    const ok = await confirm({
      title: `Delete “${p.name}”?`,
      description: `This permanently deletes the project with its ${p.taskCount} tasks, milestones, notes and files. Consider archiving instead.`,
      confirmLabel: "Delete project",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/api/projects/${p.id}`, { method: "DELETE" });
      toast.success("Project deleted");
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const menu = (p: ProjectDTO) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon-xs" variant="ghost" aria-label={`Actions for ${p.name}`} onClick={(e) => e.stopPropagation()}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => editProject(p)}>
          <Pencil /> Edit
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => duplicate(p)}>
          <Copy /> Duplicate
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => archive(p)}>
          {p.archived ? <ArchiveRestore /> : <Archive />} {p.archived ? "Restore" : "Archive"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => remove(p)} className="text-red-600 focus:text-red-600 dark:text-red-400">
          <Trash2 /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div>
      <PageHeader
        title="Projects"
        description={`${projects.length - archivedCount} active · ${archivedCount} archived`}
        actions={
          <Button onClick={newProject}>
            <Plus /> New project
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects…" className="pl-8" aria-label="Search projects" />
        </div>
        <NativeSelect value={category} onChange={(e) => setCategory(e.target.value)} className="w-auto" aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value="none">No category</option>
        </NativeSelect>
        <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto" aria-label="Status">
          <option value="">All statuses</option>
          {PROJECT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect value={priority} onChange={(e) => setPriority(e.target.value)} className="w-auto" aria-label="Priority">
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect value={quarter} onChange={(e) => setQuarter(e.target.value)} className="w-auto" aria-label="Quarter">
          <option value="">Any period</option>
          {years.map((y) =>
            [1, 2, 3, 4].map((qq) => (
              <option key={`${y}-${qq}`} value={`${y}-Q${qq}`}>
                Q{qq} {y}
              </option>
            )),
          )}
        </NativeSelect>
        <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="w-auto" aria-label="Sort">
          <option value="start">Sort: start date</option>
          <option value="end">Sort: due date</option>
          <option value="priority">Sort: priority</option>
          <option value="progress">Sort: progress</option>
          <option value="name">Sort: name</option>
          <option value="created">Sort: newest</option>
          <option value="updated">Sort: recently updated</option>
        </NativeSelect>
        {filtersOn ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQ("");
              setCategory("");
              setStatus("");
              setPriority("");
              setQuarter("");
            }}
          >
            Clear
          </Button>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          <Segmented
            value={scope}
            onChange={setScope}
            options={[
              { value: "active", label: "Active" },
              { value: "archived", label: `Archived${archivedCount ? ` (${archivedCount})` : ""}` },
              { value: "all", label: "All" },
            ]}
          />
          <Segmented
            value={layout}
            onChange={(v) => {
              setLayout(v);
              localStorage.setItem("pwt:projects-layout", v);
            }}
            options={[
              { value: "grid", label: <LayoutGrid className="h-3.5 w-3.5" />, title: "Grid" },
              { value: "list", label: <List className="h-3.5 w-3.5" />, title: "List" },
            ]}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-8 w-8" />}
          title={projects.length ? "No projects match" : "No projects yet"}
          description={projects.length ? "Try changing the filters." : "Create your first project to start planning your year."}
          action={
            projects.length ? undefined : (
              <Button onClick={newProject}>
                <Plus /> New project
              </Button>
            )
          }
        />
      ) : layout === "grid" ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => {
            const overdue = p.endDate < today && p.status !== "COMPLETED" && p.status !== "CANCELLED";
            return (
              <div
                key={p.id}
                className={cn("group relative flex flex-col rounded-xl border bg-card p-4 transition hover:border-primary/40 hover:shadow-sm", p.archived && "opacity-70")}
              >
                <div className="mb-2 flex items-start gap-2">
                  <span className="mt-1 h-3 w-3 shrink-0 rounded" style={{ background: p.color }} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/projects/${p.id}`} className="block truncate font-medium after:absolute after:inset-0 hover:underline">
                      {p.name}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      {p.code}
                      {p.categoryName ? ` · ${p.categoryName}` : ""}
                    </p>
                  </div>
                  <div className="relative z-10">{menu(p)}</div>
                </div>
                {p.description ? <p className="mb-3 line-clamp-2 text-xs text-muted-foreground">{p.description}</p> : <div className="mb-3" />}
                <div className="mt-auto space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={p.status} />
                    <PriorityBadge priority={p.priority} />
                    {p.isSample ? <SampleBadge /> : null}
                    {p.archived ? <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">Archived</span> : null}
                  </div>
                  <ProgressBar value={p.progress} color={p.color} showLabel />
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className={cn(overdue && "font-medium text-red-600 dark:text-red-400")}>
                      {overdue ? <CircleAlert className="mr-0.5 inline h-3 w-3" /> : null}
                      {formatRange(p.startDate, p.endDate)}
                    </span>
                    <span>
                      {p.completedTaskCount}/{p.taskCount} tasks
                      {p.overdueTaskCount ? <span className="text-red-600 dark:text-red-400"> · {p.overdueTaskCount} overdue</span> : null}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">Project</th>
                <th className="px-3 py-2 font-medium">Category</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Priority</th>
                <th className="px-3 py-2 font-medium">Timeline</th>
                <th className="w-40 px-3 py-2 font-medium">Progress</th>
                <th className="px-3 py-2 font-medium">Tasks</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} className={cn("border-b last:border-0 hover:bg-accent/40", p.archived && "opacity-70")}>
                  <td className="px-3 py-2">
                    <Link href={`/projects/${p.id}`} className="flex items-center gap-2 font-medium hover:underline">
                      <ColorDot color={p.color} />
                      <span className="truncate">{p.name}</span>
                      {p.isSample ? <SampleBadge /> : null}
                    </Link>
                    <span className="ml-4 text-[11px] text-muted-foreground">{p.code}</span>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{p.categoryName ?? "—"}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-3 py-2">
                    <PriorityBadge priority={p.priority} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                    {formatRange(p.startDate, p.endDate)}
                    <span className="block text-[10px]">
                      Q{quarterOf(p.startDate)}–Q{quarterOf(p.endDate)} {yearOf(p.endDate)}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <ProgressBar value={p.progress} color={p.color} showLabel />
                  </td>
                  <td className="px-3 py-2 text-xs tabular-nums text-muted-foreground">
                    {p.completedTaskCount}/{p.taskCount}
                    {p.overdueTaskCount ? <span className="block text-red-600 dark:text-red-400">{p.overdueTaskCount} overdue</span> : null}
                  </td>
                  <td className="px-2 py-2">{menu(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
