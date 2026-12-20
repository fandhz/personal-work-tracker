"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Flag, Plus, Search } from "lucide-react";
import { useApp } from "@/components/app-context";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { Segmented } from "@/components/ui/misc";
import { ColorDot, MilestoneBadge, SampleBadge } from "@/components/badges";
import { api, errorMessage } from "@/lib/client-api";
import { MILESTONE_HEX, MILESTONE_STATUSES, MILESTONE_STATUS_LABEL } from "@/lib/constants";
import { MONTHS_LONG, formatDate, monthOf, quarterOf, relativeDays, yearOf } from "@/lib/dates";
import type { MilestoneDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

export function MilestonesView({ milestones, focusId }: { milestones: MilestoneDTO[]; focusId?: string }) {
  const router = useRouter();
  const { newMilestone, editMilestone, projects, today } = useApp();
  const [q, setQ] = React.useState("");
  const [projectId, setProjectId] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [quarter, setQuarter] = React.useState("");
  const [group, setGroup] = React.useState<"month" | "project">("month");
  const focused = React.useRef(false);

  React.useEffect(() => {
    if (!focusId || focused.current) return;
    const m = milestones.find((x) => x.id === focusId);
    if (!m) return;
    focused.current = true;
    requestAnimationFrame(() => document.getElementById(`ms-${m.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
    editMilestone(m);
  }, [focusId, milestones, editMilestone]);

  const filtered = milestones.filter((m) => {
    if (q && !`${m.name} ${m.description ?? ""} ${m.projectName}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (projectId && m.projectId !== projectId) return false;
    if (status === "OVERDUE") {
      if (!(m.status === "PENDING" && m.targetDate < today)) return false;
    } else if (status && m.status !== status) return false;
    if (quarter) {
      const [y, qq] = quarter.split("-").map(Number);
      if (yearOf(m.targetDate) !== y || quarterOf(m.targetDate) !== qq) return false;
    }
    return true;
  });

  const groups = React.useMemo(() => {
    const map = new Map<string, { key: string; label: string; items: MilestoneDTO[] }>();
    for (const m of filtered) {
      const key = group === "month" ? m.targetDate.slice(0, 7) : m.projectId;
      const label = group === "month" ? `${MONTHS_LONG[monthOf(m.targetDate)]} ${yearOf(m.targetDate)}` : m.projectName;
      if (!map.has(key)) map.set(key, { key, label, items: [] });
      map.get(key)!.items.push(m);
    }
    return [...map.values()].sort((a, b) => (group === "month" ? a.key.localeCompare(b.key) : a.label.localeCompare(b.label)));
  }, [filtered, group]);

  const quarters = [...new Set(milestones.map((m) => `${yearOf(m.targetDate)}-${quarterOf(m.targetDate)}`))].sort();

  async function achieve(m: MilestoneDTO) {
    try {
      await api(`/api/milestones/${m.id}`, { method: "PATCH", body: { status: "ACHIEVED" } });
      toast.success(`Milestone “${m.name}” achieved`);
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const counts = {
    pending: milestones.filter((m) => m.status === "PENDING").length,
    achieved: milestones.filter((m) => m.status === "ACHIEVED").length,
    overdue: milestones.filter((m) => m.status === "PENDING" && m.targetDate < today).length,
  };

  return (
    <div>
      <PageHeader
        title="Milestones"
        description={`${counts.pending} pending · ${counts.achieved} achieved · ${counts.overdue} past target`}
        actions={
          <Button onClick={() => newMilestone()} disabled={!projects.length}>
            <Plus /> New milestone
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search milestones…" className="pl-8" aria-label="Search milestones" />
        </div>
        <NativeSelect value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-auto max-w-52" aria-label="Project">
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto" aria-label="Status">
          <option value="">All statuses</option>
          {MILESTONE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {MILESTONE_STATUS_LABEL[s]}
            </option>
          ))}
          <option value="OVERDUE">Pending & past target</option>
        </NativeSelect>
        <NativeSelect value={quarter} onChange={(e) => setQuarter(e.target.value)} className="w-auto" aria-label="Quarter">
          <option value="">Any quarter</option>
          {quarters.map((k) => {
            const [y, qq] = k.split("-");
            return (
              <option key={k} value={k}>
                Q{qq} {y}
              </option>
            );
          })}
        </NativeSelect>
        <div className="ml-auto">
          <Segmented
            value={group}
            onChange={setGroup}
            options={[
              { value: "month", label: "By month" },
              { value: "project", label: "By project" },
            ]}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Flag className="h-8 w-8" />}
          title={milestones.length ? "No milestones match" : "No milestones yet"}
          description="Milestones mark key checkpoints of a project and appear as diamonds on the Master Timeline."
        />
      ) : (
        <div className="space-y-5">
          {groups.map((g) => (
            <section key={g.key}>
              <h2 className="mb-2 text-sm font-semibold">
                {g.label} <span className="text-xs font-normal text-muted-foreground">{g.items.length}</span>
              </h2>
              <div className="overflow-hidden rounded-xl border bg-card">
                {g.items.map((m) => {
                  const late = m.status === "PENDING" && m.targetDate < today;
                  return (
                    <div
                      key={m.id}
                      id={`ms-${m.id}`}
                      className={cn("group flex items-center gap-3 border-b px-4 py-3 last:border-0 hover:bg-accent/40", focusId === m.id && "bg-primary/5")}
                    >
                      <span className="h-3 w-3 shrink-0 rotate-45 rounded-[2px]" style={{ background: late ? MILESTONE_HEX.MISSED : MILESTONE_HEX[m.status] }} />
                      <button type="button" onClick={() => editMilestone(m)} className="min-w-0 flex-1 text-left">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium hover:underline">{m.name}</span>
                          {m.isSample ? <SampleBadge /> : null}
                        </span>
                        {m.description ? <span className="block truncate text-xs text-muted-foreground">{m.description}</span> : null}
                      </button>
                      {group === "month" ? (
                        <Link href={`/projects/${m.projectId}`} className="hidden max-w-[200px] items-center gap-1.5 truncate text-xs text-muted-foreground hover:underline md:flex">
                          <ColorDot color={m.projectColor} /> <span className="truncate">{m.projectName}</span>
                        </Link>
                      ) : null}
                      <span className={cn("w-28 text-right text-xs", late ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                        {formatDate(m.targetDate)}
                        <span className="block text-[10px]">
                          {m.completionDate ? `achieved ${formatDate(m.completionDate, "short")}` : relativeDays(m.targetDate, today)}
                        </span>
                      </span>
                      <MilestoneBadge status={m.status} />
                      {m.status === "PENDING" ? (
                        <Button size="icon-xs" variant="ghost" onClick={() => achieve(m)} aria-label="Mark achieved" title="Mark achieved">
                          <Check />
                        </Button>
                      ) : (
                        <span className="w-6" />
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
