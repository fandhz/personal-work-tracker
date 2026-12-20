"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, Crosshair, Diamond, Filter, Plus, Repeat } from "lucide-react";
import { useApp } from "../app-context";
import { Button } from "../ui/button";
import { NativeSelect } from "../ui/input";
import { Segmented } from "../ui/misc";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { PriorityFlag, StatusBadge } from "../badges";
import { MILESTONE_HEX, STATUS_DOT } from "@/lib/constants";
import {
  MONTHS_LONG,
  MONTHS_SHORT,
  WEEKDAYS_SHORT,
  addDays,
  addMonths,
  dateOf,
  daysInMonth,
  formatDate,
  formatRange,
  makeDate,
  monthOf,
  startOfMonth,
  startOfWeek,
  weekdayOf,
  yearOf,
  type ISODate,
} from "@/lib/dates";
import { describeRecurrence, projectOccurrences } from "@/lib/recurrence";
import type { MilestoneDTO, ProjectDTO, TaskDTO } from "@/lib/types";
import { alpha, cn } from "@/lib/utils";

type View = "year" | "month" | "week" | "day";

type CalItem =
  | { kind: "project"; id: string; name: string; start: ISODate; end: ISODate; color: string; ref: ProjectDTO }
  | { kind: "task"; id: string; name: string; start: ISODate; end: ISODate; color: string; ref: TaskDTO; virtual?: boolean }
  | { kind: "milestone"; id: string; name: string; start: ISODate; end: ISODate; color: string; ref: MilestoneDTO };

const isDone = (s: string) => s === "COMPLETED" || s === "CANCELLED";

export function CalendarView({ tasks, milestones, projects }: { tasks: TaskDTO[]; milestones: MilestoneDTO[]; projects: ProjectDTO[] }) {
  const router = useRouter();
  const { today, user, openTask, newTask, editMilestone } = useApp();
  const ws = user.weekStartsOn;
  const [view, setView] = React.useState<View>("month");
  const [anchor, setAnchor] = React.useState<ISODate>(today);
  const [projectId, setProjectId] = React.useState("");
  const [show, setShow] = React.useState({ projects: true, deadlines: true, durations: false, milestones: true, recurring: true, completed: true });

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem("pwt:calendar");
      if (raw) {
        const s = JSON.parse(raw);
        if (s.view) setView(s.view);
        if (s.show) setShow((x) => ({ ...x, ...s.show }));
      }
    } catch {
      /* ignore */
    }
  }, []);
  const persist = (patch: object) => {
    try {
      const raw = localStorage.getItem("pwt:calendar");
      localStorage.setItem("pwt:calendar", JSON.stringify({ ...(raw ? JSON.parse(raw) : {}), ...patch }));
    } catch {
      /* ignore */
    }
  };

  // visible range
  const range = React.useMemo((): [ISODate, ISODate] => {
    if (view === "year") return [makeDate(yearOf(anchor), 0, 1), makeDate(yearOf(anchor), 11, 31)];
    if (view === "month") {
      const s = startOfWeek(startOfMonth(anchor), ws);
      return [s, addDays(s, 41)];
    }
    if (view === "week") {
      const s = startOfWeek(anchor, ws);
      return [s, addDays(s, 6)];
    }
    return [anchor, anchor];
  }, [view, anchor, ws]);

  const items = React.useMemo(() => {
    const out: CalItem[] = [];
    const [from, to] = range;
    const inScope = (pid: string) => !projectId || pid === projectId;
    if (show.projects)
      for (const p of projects)
        if (inScope(p.id) && p.startDate <= to && p.endDate >= from && (show.completed || !isDone(p.status)))
          out.push({ kind: "project", id: p.id, name: p.name, start: p.startDate, end: p.endDate, color: p.color, ref: p });
    for (const t of tasks) {
      if (!inScope(t.projectId)) continue;
      if (!show.completed && isDone(t.status)) continue;
      if ((show.deadlines || show.durations) && t.startDate <= to && t.dueDate >= from)
        out.push({ kind: "task", id: t.id, name: t.name, start: t.startDate, end: t.dueDate, color: t.projectColor, ref: t });
      if (show.recurring && t.recurrence && !isDone(t.status))
        for (const o of projectOccurrences(t.startDate, t.dueDate, t.recurrence, from, to, 400))
          out.push({ kind: "task", id: `${t.id}#${o.index}`, name: t.name, start: o.startDate, end: o.dueDate, color: t.projectColor, ref: t, virtual: true });
    }
    if (show.milestones)
      for (const m of milestones)
        if (inScope(m.projectId) && m.targetDate >= from && m.targetDate <= to && (show.completed || m.status === "PENDING"))
          out.push({ kind: "milestone", id: m.id, name: m.name, start: m.targetDate, end: m.targetDate, color: MILESTONE_HEX[m.status], ref: m });
    return out;
  }, [range, projects, tasks, milestones, projectId, show]);

  /** Items rendered as point entries on a day (deadlines, milestones). */
  const pointsOn = React.useCallback(
    (d: ISODate) =>
      items.filter((i) => {
        if (i.kind === "milestone") return i.start === d;
        if (i.kind === "task") return show.durations ? i.start === i.end && i.start === d : i.end === d;
        return false;
      }),
    [items, show.durations],
  );
  /** Items rendered as spans (projects, task durations). */
  const spans = React.useMemo(
    () => items.filter((i) => i.kind === "project" || (i.kind === "task" && show.durations && i.start !== i.end)),
    [items, show.durations],
  );

  function open(i: CalItem) {
    if (i.kind === "project") router.push(`/projects/${i.id}`);
    else if (i.kind === "task") openTask(i.ref.id);
    else editMilestone(i.ref);
  }

  function step(dir: -1 | 1) {
    if (view === "year") setAnchor(makeDate(yearOf(anchor) + dir, monthOf(anchor), 1));
    else if (view === "month") setAnchor(addMonths(startOfMonth(anchor), dir));
    else if (view === "week") setAnchor(addDays(anchor, 7 * dir));
    else setAnchor(addDays(anchor, dir));
  }

  const title =
    view === "year"
      ? String(yearOf(anchor))
      : view === "month"
        ? `${MONTHS_LONG[monthOf(anchor)]} ${yearOf(anchor)}`
        : view === "week"
          ? formatRange(range[0], range[1])
          : formatDate(anchor, "long");

  const weekdayHeads = Array.from({ length: 7 }, (_, i) => WEEKDAYS_SHORT[(ws + i) % 7]!);

  const toggle = (k: keyof typeof show) => (v: boolean) =>
    setShow((s) => {
      const n = { ...s, [k]: v };
      persist({ show: n });
      return n;
    });

  return (
    <div className="flex flex-col rounded-xl border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <div className="flex items-center">
          <Button size="icon-sm" variant="ghost" onClick={() => step(-1)} aria-label="Previous">
            <ChevronLeft />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAnchor(today)}>
            <Crosshair /> Today
          </Button>
          <Button size="icon-sm" variant="ghost" onClick={() => step(1)} aria-label="Next">
            <ChevronRight />
          </Button>
        </div>
        <h2 className="min-w-40 text-sm font-semibold">{title}</h2>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <NativeSelect value={projectId} onChange={(e) => setProjectId(e.target.value)} className="h-8 w-auto max-w-48 text-xs" aria-label="Project">
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline">
                <Filter /> Show
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56">
              <DropdownMenuLabel>Display</DropdownMenuLabel>
              <DropdownMenuCheckboxItem checked={show.projects} onCheckedChange={(v) => toggle("projects")(!!v)}>
                Project durations
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem checked={show.deadlines} onCheckedChange={(v) => toggle("deadlines")(!!v)}>
                Task deadlines
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem checked={show.durations} onCheckedChange={(v) => toggle("durations")(!!v)}>
                Task durations (bars)
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem checked={show.milestones} onCheckedChange={(v) => toggle("milestones")(!!v)}>
                Milestones
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem checked={show.recurring} onCheckedChange={(v) => toggle("recurring")(!!v)}>
                Future recurring occurrences
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem checked={show.completed} onCheckedChange={(v) => toggle("completed")(!!v)}>
                Completed items
              </DropdownMenuCheckboxItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Segmented
            value={view}
            onChange={(v) => {
              setView(v);
              persist({ view: v });
            }}
            options={[
              { value: "year", label: "Year" },
              { value: "month", label: "Month" },
              { value: "week", label: "Week" },
              { value: "day", label: "Day" },
            ]}
          />
        </div>
      </div>

      {view === "year" ? (
        <YearGrid
          year={yearOf(anchor)}
          items={items}
          today={today}
          ws={ws}
          weekdayHeads={weekdayHeads}
          onDay={(d) => {
            setAnchor(d);
            setView("day");
          }}
          onMonth={(m) => {
            setAnchor(makeDate(yearOf(anchor), m, 1));
            setView("month");
          }}
        />
      ) : view === "month" || view === "week" ? (
        <div>
          <div className="grid grid-cols-7 border-b text-[11px] font-medium text-muted-foreground">
            {weekdayHeads.map((w, i) => (
              <div key={w} className="px-2 py-1.5">
                {view === "week" ? `${w} ${dateOf(addDays(range[0], i))}` : w}
              </div>
            ))}
          </div>
          {Array.from({ length: view === "month" ? 6 : 1 }, (_, wi) => {
            const wStart = addDays(range[0], wi * 7);
            return (
              <WeekRow
                key={wStart}
                weekStart={wStart}
                spans={spans}
                pointsOn={pointsOn}
                today={today}
                dimMonth={view === "month" ? monthOf(anchor) : null}
                tall={view === "week"}
                onOpen={open}
                onAdd={(d) => newTask({ startDate: d, dueDate: d, projectId: projectId || undefined, openAfterCreate: true })}
                onDay={(d) => {
                  setAnchor(d);
                  setView("day");
                }}
              />
            );
          })}
        </div>
      ) : (
        <DayView
          day={anchor}
          items={items}
          today={today}
          onOpen={open}
          onAdd={() => newTask({ startDate: anchor, dueDate: anchor, projectId: projectId || undefined, openAfterCreate: true })}
        />
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-3 py-1.5 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-4 rounded-sm bg-primary/30" /> Project / task duration
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-blue-500" /> Task deadline (status color)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rotate-45 bg-amber-500" /> Milestone
        </span>
        <span className="flex items-center gap-1.5">
          <Repeat className="h-3 w-3" /> Future recurring occurrence
        </span>
        <span className="ml-auto hidden md:inline">Timezone: {user.timezone}</span>
      </div>
    </div>
  );
}

function ItemChip({ i, onOpen, today }: { i: CalItem; onOpen: (i: CalItem) => void; today: ISODate }) {
  if (i.kind === "milestone")
    return (
      <button type="button" onClick={() => onOpen(i)} className="flex w-full items-center gap-1 truncate rounded px-1 py-0.5 text-left text-[11px] hover:bg-accent" title={`Milestone: ${i.name}`}>
        <span className="h-2 w-2 shrink-0 rotate-45 rounded-[1px]" style={{ background: i.color }} />
        <span className="truncate font-medium">{i.name}</span>
      </button>
    );
  if (i.kind === "task") {
    const late = !i.virtual && !isDone(i.ref.status) && i.end < today;
    return (
      <button
        type="button"
        onClick={() => onOpen(i)}
        className={cn(
          "flex w-full items-center gap-1 truncate rounded px-1 py-0.5 text-left text-[11px] hover:bg-accent",
          i.virtual && "border border-dashed opacity-70",
          i.ref.status === "COMPLETED" && !i.virtual && "text-muted-foreground line-through",
        )}
        title={`${i.name} — ${i.ref.projectName}${i.virtual ? ` (upcoming: ${describeRecurrence(i.ref.recurrence)})` : ""}`}
      >
        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", i.virtual ? "bg-muted-foreground" : STATUS_DOT[i.ref.status])} />
        {i.virtual ? <Repeat className="h-2.5 w-2.5 shrink-0" /> : null}
        <span className={cn("truncate", late && "text-red-600 dark:text-red-400")}>{i.name}</span>
      </button>
    );
  }
  return null;
}

function WeekRow({
  weekStart,
  spans,
  pointsOn,
  today,
  dimMonth,
  tall,
  onOpen,
  onAdd,
  onDay,
}: {
  weekStart: ISODate;
  spans: CalItem[];
  pointsOn: (d: ISODate) => CalItem[];
  today: ISODate;
  dimMonth: number | null;
  tall: boolean;
  onOpen: (i: CalItem) => void;
  onAdd: (d: ISODate) => void;
  onDay: (d: ISODate) => void;
}) {
  const wEnd = addDays(weekStart, 6);
  const maxLanes = tall ? 10 : 3;
  const LANE = 18;
  const lanes: { i: CalItem; lane: number; c0: number; c1: number }[] = [];
  const laneEnds: ISODate[] = [];
  let hiddenSpans = 0;
  const weekSpans = spans
    .filter((s) => s.start <= wEnd && s.end >= weekStart)
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "project" ? -1 : 1) || a.start.localeCompare(b.start) || b.end.localeCompare(a.end));
  for (const s of weekSpans) {
    const cs = s.start < weekStart ? weekStart : s.start;
    const ce = s.end > wEnd ? wEnd : s.end;
    let lane = laneEnds.findIndex((e) => e < cs);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(ce);
    } else laneEnds[lane] = ce;
    if (lane >= maxLanes) {
      hiddenSpans++;
      continue;
    }
    lanes.push({ i: s, lane, c0: Math.round((Date.parse(cs) - Date.parse(weekStart)) / 86_400_000), c1: Math.round((Date.parse(ce) - Date.parse(weekStart)) / 86_400_000) });
  }
  const usedLanes = Math.min(maxLanes, laneEnds.length) + (hiddenSpans ? 1 : 0);
  const pointLimit = tall ? 30 : 3;

  return (
    <div className="relative grid grid-cols-7 border-b last:border-b-0">
      {Array.from({ length: 7 }, (_, c) => {
        const d = addDays(weekStart, c);
        const pts = pointsOn(d);
        const outside = dimMonth !== null && monthOf(d) !== dimMonth;
        return (
          <div
            key={d}
            className={cn("group relative border-r last:border-r-0", tall ? "min-h-[420px]" : "min-h-[112px]", outside && "bg-muted/30", (weekdayOf(d) === 0 || weekdayOf(d) === 6) && "bg-[hsl(var(--gantt-weekend))]")}
          >
            <div className="flex items-center justify-between px-1.5 pt-1">
              <button
                type="button"
                onClick={() => onDay(d)}
                className={cn(
                  "flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs hover:bg-accent",
                  d === today && "bg-primary font-semibold text-primary-foreground hover:bg-primary",
                  outside && d !== today && "text-muted-foreground",
                )}
                aria-label={`Open ${formatDate(d, "long")}`}
              >
                {dateOf(d) === 1 && !tall ? `${MONTHS_SHORT[monthOf(d)]} 1` : dateOf(d)}
              </button>
              <button
                type="button"
                onClick={() => onAdd(d)}
                className="rounded p-0.5 text-muted-foreground opacity-0 hover:bg-accent hover:text-foreground focus:opacity-100 group-hover:opacity-100"
                aria-label={`Add task on ${formatDate(d)}`}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-px px-1 pb-1" style={{ paddingTop: usedLanes * LANE }}>
              {pts.slice(0, pointLimit).map((i) => (
                <ItemChip key={`${i.kind}-${i.id}`} i={i} onOpen={onOpen} today={today} />
              ))}
              {pts.length > pointLimit ? (
                <button type="button" onClick={() => onDay(d)} className="px-1 text-[10px] font-medium text-muted-foreground hover:underline">
                  +{pts.length - pointLimit} more
                </button>
              ) : null}
            </div>
          </div>
        );
      })}
      {/* span overlay */}
      <div className="pointer-events-none absolute inset-x-0 top-8">
        {lanes.map(({ i, lane, c0, c1 }) => {
          const startsHere = i.start >= weekStart;
          const endsHere = i.end <= wEnd;
          return (
            <button
              type="button"
              key={`${i.kind}-${i.id}-${weekStart}`}
              onClick={() => onOpen(i)}
              className={cn(
                "pointer-events-auto absolute flex items-center truncate px-1.5 text-left text-[11px] font-medium hover:brightness-95",
                startsHere ? "rounded-l" : "",
                endsHere ? "rounded-r" : "",
              )}
              style={{
                top: lane * LANE,
                height: LANE - 3,
                left: `calc(${(c0 / 7) * 100}% + 3px)`,
                width: `calc(${((c1 - c0 + 1) / 7) * 100}% - 6px)`,
                background: alpha(i.color, i.kind === "project" ? 0.18 : 0.12),
                borderLeft: startsHere ? `3px solid ${i.color}` : undefined,
              }}
              title={`${i.kind === "project" ? "Project" : "Task"}: ${i.name} (${formatRange(i.start, i.end)})`}
            >
              <span className="truncate">
                {!startsHere ? "← " : ""}
                {i.name}
                {!endsHere ? " →" : ""}
              </span>
            </button>
          );
        })}
        {hiddenSpans ? (
          <span className="absolute left-2 text-[10px] text-muted-foreground" style={{ top: maxLanes * LANE }}>
            +{hiddenSpans} more bars — open the week or day view
          </span>
        ) : null}
      </div>
    </div>
  );
}

function DayView({ day, items, today, onOpen, onAdd }: { day: ISODate; items: CalItem[]; today: ISODate; onOpen: (i: CalItem) => void; onAdd: () => void }) {
  const ms = items.filter((i) => i.kind === "milestone" && i.start === day);
  const due = items.filter((i) => i.kind === "task" && i.end === day);
  const starting = items.filter((i) => i.kind === "task" && !i.virtual && i.start === day && i.end !== day);
  const active = items.filter((i) => i.kind === "task" && !i.virtual && i.start < day && i.end > day);
  const projs = items.filter((i) => i.kind === "project" && i.start <= day && i.end >= day);

  const section = (title: string, list: CalItem[], empty?: string) => (
    <section>
      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title} <span className="font-normal">({list.length})</span>
      </h3>
      {list.length === 0 ? (
        <p className="text-xs text-muted-foreground">{empty ?? "Nothing."}</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {list.map((i) => (
            <li key={`${i.kind}-${i.id}`}>
              <button type="button" onClick={() => onOpen(i)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-accent/40">
                {i.kind === "milestone" ? (
                  <Diamond className="h-4 w-4" style={{ color: i.color }} fill={i.color} />
                ) : i.kind === "project" ? (
                  <span className="h-3 w-3 rounded" style={{ background: i.color }} />
                ) : (
                  <PriorityFlag priority={i.ref.priority} />
                )}
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-sm", i.kind === "task" && i.virtual && "italic")}>
                    {i.name}
                    {i.kind === "task" && i.virtual ? " (upcoming occurrence)" : ""}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {i.kind === "task" ? `${i.ref.projectName} · ${formatRange(i.start, i.end)}` : i.kind === "milestone" ? i.ref.projectName : formatRange(i.start, i.end)}
                  </span>
                </span>
                {i.kind === "task" && !i.virtual ? <StatusBadge status={i.ref.status} /> : null}
                {i.kind === "project" ? <span className="text-xs tabular-nums text-muted-foreground">{i.ref.progress}%</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className="space-y-5 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm">
          <CalendarDays className="h-4 w-4 text-muted-foreground" />
          <span className="font-medium">{formatDate(day, "long")}</span>
          {day === today ? <span className="rounded bg-primary px-1.5 text-[10px] font-medium text-primary-foreground">Today</span> : null}
        </div>
        <Button size="sm" onClick={onAdd}>
          <Plus /> Add task on this day
        </Button>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          {section("Milestones", ms, "No milestones on this day.")}
          {section("Due this day", due, "No deadlines.")}
          {section("Starting this day", starting)}
        </div>
        <div className="space-y-5">
          {section("In progress (spanning this day)", active)}
          {section("Active projects", projs)}
        </div>
      </div>
    </div>
  );
}

function YearGrid({
  year,
  items,
  today,
  ws,
  weekdayHeads,
  onDay,
  onMonth,
}: {
  year: number;
  items: CalItem[];
  today: ISODate;
  ws: number;
  weekdayHeads: string[];
  onDay: (d: ISODate) => void;
  onMonth: (m: number) => void;
}) {
  const perDay = React.useMemo(() => {
    const m = new Map<ISODate, { due: number; ms: number; late: number }>();
    for (const i of items) {
      if (i.kind === "project") continue;
      const key = i.kind === "milestone" ? i.start : i.end;
      const e = m.get(key) ?? { due: 0, ms: 0, late: 0 };
      if (i.kind === "milestone") e.ms++;
      else {
        e.due++;
        if (!i.virtual && !isDone(i.ref.status) && i.end < today) e.late++;
      }
      m.set(key, e);
    }
    return m;
  }, [items, today]);

  return (
    <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: 12 }, (_, m) => {
        const first = makeDate(year, m, 1);
        const lead = (weekdayOf(first) - ws + 7) % 7;
        const n = daysInMonth(year, m);
        return (
          <div key={m}>
            <button type="button" onClick={() => onMonth(m)} className="mb-1 text-sm font-semibold hover:underline">
              {MONTHS_LONG[m]}
            </button>
            <div className="grid grid-cols-7 gap-px text-center text-[10px]">
              {weekdayHeads.map((w) => (
                <span key={w} className="text-muted-foreground">
                  {w.slice(0, 2)}
                </span>
              ))}
              {Array.from({ length: lead }, (_, k) => (
                <span key={`l${k}`} />
              ))}
              {Array.from({ length: n }, (_, k) => {
                const d = makeDate(year, m, k + 1);
                const e = perDay.get(d);
                const intensity = e ? Math.min(1, e.due / 4) : 0;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onDay(d)}
                    className={cn(
                      "relative flex aspect-square items-center justify-center rounded text-[11px] hover:ring-1 hover:ring-ring",
                      d === today && "font-bold ring-2 ring-primary",
                      e?.late && "text-red-600 dark:text-red-400",
                    )}
                    style={{ background: e?.due ? `hsl(var(--primary) / ${0.1 + intensity * 0.45})` : undefined }}
                    title={e ? `${formatDate(d)}: ${e.due} task deadline(s)${e.ms ? `, ${e.ms} milestone(s)` : ""}${e.late ? `, ${e.late} overdue` : ""}` : formatDate(d)}
                  >
                    {k + 1}
                    {e?.ms ? <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rotate-45 bg-amber-500" /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
