"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CircleAlert,
  Crosshair,
  Eye,
  EyeOff,
  Filter,
  Flag,
  GitBranch,
  Plus,
  Repeat,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useApp } from "../app-context";
import { Button } from "../ui/button";
import { Segmented, Tooltip } from "../ui/misc";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { SampleBadge } from "../badges";
import { api, errorMessage } from "@/lib/client-api";
import {
  MILESTONE_HEX,
  MILESTONE_STATUS_LABEL,
  PRIORITIES,
  PRIORITY_LABEL,
  STATUS_DOT,
  STATUS_LABEL,
  TASK_STATUSES,
  type PriorityValue,
  type TaskStatusValue,
} from "@/lib/constants";
import {
  MONTHS_LONG,
  MONTHS_SHORT,
  WEEKDAYS_SHORT,
  addDays,
  dateOf,
  dayNumber,
  daysInMonth,
  daysInYear,
  diffDays,
  formatDate,
  formatRange,
  fromDayNumber,
  isoWeek,
  makeDate,
  monthOf,
  quarterOf,
  startOfQuarter,
  startOfWeek,
  startOfYear,
  weekdayOf,
  yearOf,
  type ISODate,
} from "@/lib/dates";
import type { CategoryDTO, GanttDependency, GanttMilestone, GanttProject, GanttTask, MilestoneDTO } from "@/lib/types";
import { alpha, cn } from "@/lib/utils";

type View = "year" | "quarter" | "month" | "week" | "day";
const VIEW_FIT_DAYS: Record<View, number> = { year: 365, quarter: 91, month: 31, week: 7, day: 2 };
const ROW_H = 34;
const HEADER_ROW_H = 22;
const MIN_PPD = 2;
const MAX_PPD = 480;

type Row =
  | { kind: "project"; key: string; p: GanttProject; matchCount: number }
  | { kind: "milestones"; key: string; p: GanttProject }
  | { kind: "task"; key: string; p: GanttProject; t: GanttTask; depth: 1 | 2; hasChildren: boolean };

type DragTarget =
  | { type: "project"; id: string; name: string; start: ISODate; end: ISODate; p: GanttProject }
  | { type: "task"; id: string; name: string; start: ISODate; end: ISODate; t: GanttTask }
  | { type: "milestone"; id: string; name: string; start: ISODate; end: ISODate; m: GanttMilestone };
type DragKind = "move" | "start" | "end";

interface DragState {
  target: DragTarget;
  kind: DragKind;
  x0: number;
  delta: number;
  moved: boolean;
}

export interface GanttProps {
  projects: GanttProject[];
  dependencies: GanttDependency[];
  year: number;
  categories: CategoryDTO[];
  storageKey?: string;
  compact?: boolean;
  height?: string;
  onYearChange?: (y: number) => void;
}

export function Gantt({ projects, dependencies, year, categories, storageKey = "main", compact, height, onYearChange }: GanttProps) {
  const router = useRouter();
  const { openTask, newTask, newMilestone, editMilestone, today, user } = useApp();
  const weekStartsOn = user.weekStartsOn;

  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [leftW, setLeftW] = React.useState(300);
  const [availW, setAvailW] = React.useState(900);
  const [view, setView] = React.useState<View>("year");
  const [ppd, setPpd] = React.useState(3);
  const pendingScroll = React.useRef<{ date?: ISODate; px?: number; anchorClientX?: number } | null>(null);
  const initialised = React.useRef(false);

  // filters & UI state
  const [expanded, setExpanded] = React.useState<Set<string>>(() => new Set(projects.map((p) => p.id)));
  const [hidden, setHidden] = React.useState<Set<string>>(new Set());
  const [catFilter, setCatFilter] = React.useState<Set<string>>(new Set());
  const [statusFilter, setStatusFilter] = React.useState<Set<TaskStatusValue>>(new Set());
  const [prioFilter, setPrioFilter] = React.useState<Set<PriorityValue>>(new Set());
  const [search, setSearch] = React.useState("");
  const [showCompleted, setShowCompleted] = React.useState(true);
  const [showDeps, setShowDeps] = React.useState(true);
  const [showMilestones, setShowMilestones] = React.useState(true);

  // drag + optimistic overrides
  const drag = React.useRef<DragState | null>(null);
  const [preview, setPreview] = React.useState<{ id: string; start: ISODate; end: ISODate } | null>(null);
  const [overrides, setOverrides] = React.useState<Map<string, { start: ISODate; end: ISODate }>>(new Map());
  const [hover, setHover] = React.useState<{ x: number; y: number; content: React.ReactNode } | null>(null);
  const [scrollX, setScrollX] = React.useState(0);
  const scrollRaf = React.useRef<number | null>(null);

  React.useEffect(() => setOverrides(new Map()), [projects]);

  // ── persistence ──────────────────────────────────────────
  const lsKey = `pwt:gantt:${storageKey}`;
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(lsKey);
      if (raw) {
        const s = JSON.parse(raw);
        if (Array.isArray(s.expanded)) setExpanded(new Set(s.expanded));
        if (Array.isArray(s.hidden)) setHidden(new Set(s.hidden));
        if (typeof s.showCompleted === "boolean") setShowCompleted(s.showCompleted);
        if (typeof s.showDeps === "boolean") setShowDeps(s.showDeps);
        if (typeof s.showMilestones === "boolean") setShowMilestones(s.showMilestones);
      }
    } catch {
      /* ignore */
    }
  }, [lsKey]);
  const persist = React.useCallback(
    (patch: Record<string, unknown>) => {
      try {
        const raw = localStorage.getItem(lsKey);
        const s = raw ? JSON.parse(raw) : {};
        localStorage.setItem(lsKey, JSON.stringify({ ...s, ...patch }));
      } catch {
        /* ignore */
      }
    },
    [lsKey],
  );

  // ── geometry ─────────────────────────────────────────────
  const yStart = startOfYear(year);
  const yStartDay = dayNumber(yStart);
  const nDays = daysInYear(year);
  const totalW = Math.round(nDays * ppd);
  const x = React.useCallback((d: ISODate) => (dayNumber(d) - yStartDay) * ppd, [yStartDay, ppd]);
  const dateAtX = React.useCallback(
    (px: number) => fromDayNumber(yStartDay + Math.max(0, Math.min(nDays - 1, Math.floor(px / ppd)))),
    [yStartDay, nDays, ppd],
  );
  const todayInYear = yearOf(today) === year;

  React.useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => {
      const lw = window.innerWidth < 768 ? 170 : compact ? 260 : 300;
      setLeftW(lw);
      setAvailW(Math.max(300, el.clientWidth - lw - 2));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [compact]);

  const fitPpd = React.useCallback(
    (v: View) => Math.min(MAX_PPD, Math.max(MIN_PPD, availW / VIEW_FIT_DAYS[v])),
    [availW],
  );

  const periodStart = React.useCallback(
    (v: View, d: ISODate): ISODate => {
      if (v === "year") return yStart;
      if (v === "quarter") return startOfQuarter(year, quarterOf(d));
      if (v === "month") return makeDate(yearOf(d), monthOf(d), 1);
      if (v === "week") return startOfWeek(d, weekStartsOn);
      return d;
    },
    [yStart, year, weekStartsOn],
  );

  const centerDate = React.useCallback((): ISODate => {
    const el = scrollRef.current;
    if (!el) return todayInYear ? today : yStart;
    return dateAtX(el.scrollLeft + availW / 2);
  }, [availW, dateAtX, today, todayInYear, yStart]);

  const applyView = React.useCallback(
    (v: View, anchor?: ISODate) => {
      const a = anchor ?? centerDate();
      setView(v);
      setPpd(fitPpd(v));
      pendingScroll.current = { date: periodStart(v, a) };
      persist({ view: v });
    },
    [centerDate, fitPpd, periodStart, persist],
  );

  // initial view once width is known
  React.useEffect(() => {
    if (initialised.current || availW <= 300) return;
    initialised.current = true;
    let v: View = compact ? "quarter" : "year";
    try {
      const raw = localStorage.getItem(lsKey);
      const s = raw ? JSON.parse(raw) : {};
      if (s.view && s.view in VIEW_FIT_DAYS) v = s.view;
    } catch {
      /* ignore */
    }
    const anchor = todayInYear ? today : compact && projects[0] ? (projects[0].startDate > yStart ? projects[0].startDate : yStart) : yStart;
    setView(v);
    setPpd(fitPpd(v));
    pendingScroll.current = { date: periodStart(v, anchor) };
  }, [availW, compact, fitPpd, lsKey, periodStart, projects, today, todayInYear, yStart]);

  // refit when the container resizes (keeps the selected view "fitting")
  const lastAvail = React.useRef(availW);
  React.useEffect(() => {
    if (!initialised.current || Math.abs(lastAvail.current - availW) < 4) return;
    lastAvail.current = availW;
    const c = centerDate();
    setPpd(fitPpd(view));
    pendingScroll.current = { date: periodStart(view, c) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availW]);

  React.useLayoutEffect(() => {
    const el = scrollRef.current;
    const ps = pendingScroll.current;
    if (!el || !ps) return;
    if (ps.date) el.scrollLeft = Math.max(0, x(ps.date));
    else if (ps.px !== undefined) el.scrollLeft = Math.max(0, ps.px);
    pendingScroll.current = null;
  }, [ppd, x]);

  const zoom = React.useCallback(
    (factor: number, anchorClientX?: number) => {
      const el = scrollRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const offset = anchorClientX !== undefined ? anchorClientX - rect.left - leftW : availW / 2;
      const dayAtAnchor = (el.scrollLeft + offset) / ppd;
      const next = Math.min(MAX_PPD, Math.max(MIN_PPD, ppd * factor));
      pendingScroll.current = { px: dayAtAnchor * next - offset };
      setPpd(next);
    },
    [availW, leftW, ppd],
  );

  // ctrl/cmd + wheel zoom
  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoom]);

  function step(dir: -1 | 1) {
    const el = scrollRef.current;
    if (!el) return;
    const c = centerDate();
    let target: ISODate;
    if (view === "year") target = addDays(c, dir * 91);
    else if (view === "quarter") target = startOfQuarter(year, Math.min(4, Math.max(1, quarterOf(c) + dir)));
    else if (view === "month") target = makeDate(yearOf(c), monthOf(c) + dir, 1);
    else if (view === "week") target = addDays(startOfWeek(c, weekStartsOn), dir * 7);
    else target = addDays(c, dir);
    el.scrollTo({ left: Math.max(0, x(periodStart(view, target))), behavior: "smooth" });
  }

  function goToday() {
    const el = scrollRef.current;
    if (!el) return;
    if (!todayInYear) {
      toast.info(`Today (${formatDate(today)}) is outside ${year}.`);
      el.scrollTo({ left: today < yStart ? 0 : totalW, behavior: "smooth" });
      return;
    }
    el.scrollTo({ left: Math.max(0, x(today) - availW / 3), behavior: "smooth" });
  }

  // ── rows (filtering & hierarchy) ─────────────────────────
  const q = search.trim().toLowerCase();
  const filtersActive = statusFilter.size > 0 || prioFilter.size > 0 || q.length > 0;
  const rows: Row[] = React.useMemo(() => {
    const out: Row[] = [];
    const taskOk = (t: GanttTask) =>
      (statusFilter.size === 0 || statusFilter.has(t.status)) &&
      (prioFilter.size === 0 || prioFilter.has(t.priority)) &&
      (showCompleted || (t.status !== "COMPLETED" && t.status !== "CANCELLED"));
    const textOk = (s: string) => !q || s.toLowerCase().includes(q);

    for (const p of projects) {
      if (hidden.has(p.id)) continue;
      if (catFilter.size && !catFilter.has(p.categoryId ?? "none")) continue;
      if (!showCompleted && (p.status === "COMPLETED" || p.status === "CANCELLED")) continue;
      const projectText = textOk(`${p.name} ${p.code}`);
      const filtered: { t: GanttTask; children: GanttTask[] }[] = [];
      let matchCount = 0;
      for (const t of p.tasks) {
        const kids = t.children.filter((c) => taskOk(c) && (projectText || textOk(c.name)));
        const selfOk = taskOk(t) && (projectText || textOk(t.name));
        if (selfOk || kids.length) {
          filtered.push({ t, children: filtersActive ? kids : t.children.filter((c) => showCompleted || (c.status !== "COMPLETED" && c.status !== "CANCELLED")) });
          matchCount += (selfOk ? 1 : 0) + kids.length;
        }
      }
      if (filtersActive && !projectText && filtered.length === 0) continue;
      if (filtersActive && projectText && (statusFilter.size || prioFilter.size) && filtered.length === 0) continue;
      out.push({ kind: "project", key: p.id, p, matchCount });
      const isOpen = expanded.has(p.id) || (q.length > 0 && filtered.length > 0);
      if (!isOpen) continue;
      if (showMilestones && p.milestones.length) out.push({ kind: "milestones", key: `${p.id}:ms`, p });
      for (const { t, children } of filtered) {
        out.push({ kind: "task", key: t.id, p, t, depth: 1, hasChildren: t.children.length > 0 });
        const childOpen = expanded.has(t.id) || (q.length > 0 && children.length > 0 && !textOk(t.name));
        if (childOpen) for (const c of children) out.push({ kind: "task", key: c.id, p, t: c, depth: 2, hasChildren: false });
      }
    }
    return out;
  }, [projects, hidden, catFilter, statusFilter, prioFilter, q, showCompleted, expanded, showMilestones, filtersActive]);

  const rowIndex = React.useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r, i) => r.kind === "task" && m.set(r.t.id, i));
    return m;
  }, [rows]);

  const toggleExpand = (id: string) =>
    setExpanded((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      persist({ expanded: [...n] });
      return n;
    });
  const expandAll = () => {
    const ids = new Set<string>();
    projects.forEach((p) => {
      ids.add(p.id);
      p.tasks.forEach((t) => t.children.length && ids.add(t.id));
    });
    setExpanded(ids);
    persist({ expanded: [...ids] });
  };
  const collapseAll = () => {
    setExpanded(new Set());
    persist({ expanded: [] });
  };
  const toggleHidden = (id: string) =>
    setHidden((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      persist({ hidden: [...n] });
      return n;
    });

  // ── dates with overrides / preview ───────────────────────
  const range = (id: string, start: ISODate, end: ISODate) => {
    if (preview?.id === id) return { start: preview.start, end: preview.end };
    return overrides.get(id) ?? { start, end };
  };

  // ── drag & drop ──────────────────────────────────────────
  function computeRange(d: DragState, delta: number) {
    const { start, end } = d.target;
    if (d.kind === "move") return { start: addDays(start, delta), end: addDays(end, delta) };
    if (d.kind === "start") {
      const s = addDays(start, delta);
      return { start: s > end ? end : s, end };
    }
    const e = addDays(end, delta);
    return { start, end: e < start ? start : e };
  }

  function dragHandlers(target: DragTarget, kind: DragKind) {
    return {
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch {
          /* pointer not active (e.g. synthetic event) */
        }
        drag.current = { target, kind, x0: e.clientX, delta: 0, moved: false };
        setHover(null);
      },
      onPointerMove: (e: React.PointerEvent) => {
        const d = drag.current;
        if (!d || d.target.id !== target.id || d.kind !== kind) return;
        if (Math.abs(e.clientX - d.x0) > 3) d.moved = true;
        const delta = Math.round((e.clientX - d.x0) / ppd);
        if (delta !== d.delta || (d.moved && !preview)) {
          d.delta = delta;
          const r = computeRange(d, delta);
          setPreview({ id: target.id, ...r });
          setHover({
            x: e.clientX,
            y: e.clientY,
            content: (
              <span>
                <b>{target.name}</b>
                <br />
                {target.type === "milestone" ? formatDate(r.start) : formatRange(r.start, r.end)}
                {delta ? ` (${delta > 0 ? "+" : ""}${delta}d)` : ""}
              </span>
            ),
          });
        }
      },
      onPointerUp: (e: React.PointerEvent) => {
        const d = drag.current;
        drag.current = null;
        try {
          (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        setHover(null);
        if (!d) return;
        if (!d.moved || d.delta === 0) {
          setPreview(null);
          if (!d.moved) openItem(d.target);
          return;
        }
        const r = computeRange(d, d.delta);
        setPreview(null);
        void commit(d, r);
      },
      onPointerCancel: () => {
        drag.current = null;
        setPreview(null);
        setHover(null);
      },
    };
  }

  function openItem(t: DragTarget) {
    if (t.type === "project") router.push(`/projects/${t.id}`);
    else if (t.type === "task") openTask(t.id);
    else void openMilestone(t.m);
  }

  async function openMilestone(m: GanttMilestone) {
    try {
      const list = await api<MilestoneDTO[]>(`/api/milestones?projectId=${encodeURIComponent(m.projectId)}`);
      const full = list.find((x) => x.id === m.id);
      if (full) editMilestone(full);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function commit(d: DragState, r: { start: ISODate; end: ISODate }) {
    const { target, kind } = d;
    const days = diffDays(target.start, r.start);
    // Only this drag's rows; merged functionally so overlapping drags don't drop each other.
    const next = new Map<string, { start: ISODate; end: ISODate }>();
    next.set(target.id, r);
    if (kind === "move" && target.type === "project") {
      for (const t of target.p.tasks) {
        next.set(t.id, { start: addDays(t.startDate, days), end: addDays(t.dueDate, days) });
        for (const c of t.children) next.set(c.id, { start: addDays(c.startDate, days), end: addDays(c.dueDate, days) });
      }
      for (const m of target.p.milestones) next.set(m.id, { start: addDays(m.targetDate, days), end: addDays(m.targetDate, days) });
    }
    if (kind === "move" && target.type === "task") {
      for (const c of target.t.children) next.set(c.id, { start: addDays(c.startDate, days), end: addDays(c.dueDate, days) });
    }
    setOverrides((prev) => {
      const merged = new Map(prev);
      next.forEach((v, k) => merged.set(k, v));
      return merged;
    });
    const rollback = () =>
      setOverrides((prev) => {
        const restored = new Map(prev);
        next.forEach((_v, k) => restored.delete(k));
        return restored;
      });

    const run = async (undo: boolean) => {
      const sign = undo ? -1 : 1;
      if (target.type === "milestone") {
        await api(`/api/milestones/${target.id}`, { method: "PATCH", body: { targetDate: undo ? target.start : r.start } });
      } else if (kind === "move") {
        const url = target.type === "project" ? `/api/projects/${target.id}/shift` : `/api/tasks/${target.id}/shift`;
        await api(url, { method: "POST", body: { days: days * sign } });
      } else if (target.type === "project") {
        await api(`/api/projects/${target.id}`, {
          method: "PATCH",
          body: undo ? { startDate: target.start, endDate: target.end } : { startDate: r.start, endDate: r.end },
        });
      } else {
        await api(`/api/tasks/${target.id}`, {
          method: "PATCH",
          body: undo ? { startDate: target.start, dueDate: target.end } : { startDate: r.start, dueDate: r.end },
        });
      }
    };

    try {
      await run(false);
      router.refresh();
      const what = kind === "move" ? "Moved" : "Resized";
      toast.success(`${what} “${target.name}”`, {
        description: target.type === "milestone" ? formatDate(r.start) : formatRange(r.start, r.end),
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              await run(true);
              router.refresh();
            } catch (e) {
              toast.error(errorMessage(e));
            }
          },
        },
      });
    } catch (e) {
      toast.error(errorMessage(e));
      rollback();
    }
  }

  // ── header model ─────────────────────────────────────────
  const header = React.useMemo(() => {
    const quarters = [1, 2, 3, 4].map((qn) => {
      const s = startOfQuarter(year, qn);
      const e = makeDate(year, qn * 3, 0);
      return { key: `q${qn}`, left: x(s), width: (diffDays(s, e) + 1) * ppd, label: `Q${qn} ${year}` };
    });
    const months = Array.from({ length: 12 }, (_, m) => {
      const s = makeDate(year, m, 1);
      const w = daysInMonth(year, m) * ppd;
      return { key: `m${m}`, left: x(s), width: w, label: w > 90 ? `${MONTHS_LONG[m]}${ppd >= 12 ? ` ${year}` : ""}` : MONTHS_SHORT[m] };
    });
    const weeks: { key: string; left: number; width: number; label: string; start: ISODate }[] = [];
    for (let ws = startOfWeek(yStart, weekStartsOn), i = 0; ws <= makeDate(year, 11, 31); ws = addDays(ws, 7), i++) {
      const w = 7 * ppd;
      const num = weekStartsOn === 1 ? isoWeek(ws) : i + 1;
      weeks.push({
        key: ws,
        left: x(ws),
        width: w,
        start: ws,
        label: ws < yStart && w < 60 ? "" : w >= 110 ? `W${num} · ${formatDate(ws, "short")} – ${formatDate(addDays(ws, 6), "short")}` : w >= 32 ? `W${num}` : w >= 24 ? String(num) : "",
      });
    }
    const days =
      ppd >= 12
        ? Array.from({ length: nDays }, (_, i) => {
            const d = fromDayNumber(yStartDay + i);
            const wd = weekdayOf(d);
            return {
              key: d,
              left: i * ppd,
              d,
              wd,
              label: ppd >= 70 ? `${WEEKDAYS_SHORT[wd]} ${dateOf(d)}` : ppd >= 44 ? `${WEEKDAYS_SHORT[wd].slice(0, 2)} ${dateOf(d)}` : String(dateOf(d)),
            };
          })
        : [];
    return { quarters, months, weeks, days };
  }, [year, x, ppd, yStart, weekStartsOn, nDays, yStartDay]);

  const headerRows = ppd < 12 ? (["q", "m", "w"] as const) : (["m", "w", "d"] as const);
  const headerH = HEADER_ROW_H * headerRows.length;
  const bodyH = rows.length * ROW_H;

  // weekends for shading
  const weekendBlocks = React.useMemo(() => {
    if (ppd < 6) return [];
    const out: number[] = [];
    for (let i = 0; i < nDays; i++) {
      const wd = new Date((yStartDay + i) * 86_400_000).getUTCDay();
      if (wd === 0 || wd === 6) out.push(i);
    }
    return out;
  }, [ppd, nDays, yStartDay]);

  // ── bar renderer ─────────────────────────────────────────
  function renderBar({
    id,
    name,
    start,
    end,
    color,
    progress,
    status,
    level,
    target,
    extra,
  }: {
    id: string;
    name: string;
    start: ISODate;
    end: ISODate;
    color: string;
    progress: number;
    status: string;
    level: 0 | 1 | 2;
    target: DragTarget;
    extra?: React.ReactNode;
  }) {
    const r = range(id, start, end);
    let left = x(r.start);
    let width = (diffDays(r.start, r.end) + 1) * ppd;
    const clipStart = left < 0;
    const clipEnd = left + width > totalW;
    if (clipStart) {
      width += left;
      left = 0;
    }
    if (clipEnd) width = totalW - left;
    if (width <= 0) return null;
    const h = level === 0 ? 22 : level === 1 ? 18 : 14;
    const top = (ROW_H - h) / 2;
    const done = status === "COMPLETED";
    const overdue = !done && status !== "CANCELLED" && r.end < today;
    const dueSoon = !done && !overdue && diffDays(today, r.end) <= 7 && r.end >= today;
    const labelInside = width > name.length * 6.4 + 44 && level < 2;
    const isDragging = preview?.id === id;
    const handleW = Math.min(8, Math.max(4, width / 4));
    return (
      <>
        <div
          role="button"
          tabIndex={0}
          aria-label={`${name}, ${formatRange(r.start, r.end)}, ${progress}%`}
          className={cn(
            "group/bar absolute flex cursor-grab touch-none select-none items-center overflow-hidden rounded-[5px] text-[11px] font-medium text-foreground shadow-sm transition-shadow hover:shadow-md active:cursor-grabbing",
            isDragging && "z-20 shadow-lg ring-2 ring-primary/50",
            overdue && "ring-1 ring-red-500",
            status === "CANCELLED" && "opacity-50",
          )}
          style={{
            left,
            width: Math.max(width, 3),
            top,
            height: h,
            background: alpha(color, level === 0 ? 0.16 : 0.13),
            borderLeft: clipStart ? `2px dashed ${color}` : `3px solid ${color}`,
            borderRight: overdue ? "3px solid #ef4444" : dueSoon ? "3px solid #f59e0b" : clipEnd ? `2px dashed ${color}` : `1px solid ${alpha(color, 0.45)}`,
          }}
          onKeyDown={(e) => e.key === "Enter" && openItem(target)}
          onMouseEnter={(e) =>
            !drag.current &&
            setHover({
              x: e.clientX,
              y: e.clientY,
              content: (
                <span className="block space-y-0.5">
                  <b className="block">{name}</b>
                  <span className="block opacity-80">
                    {formatRange(r.start, r.end)} · {diffDays(r.start, r.end) + 1}d
                  </span>
                  <span className="block opacity-80">
                    {STATUS_LABEL[status as TaskStatusValue] ?? status} · {progress}%{overdue ? " · OVERDUE" : ""}
                  </span>
                  <span className="block opacity-60">Drag to move · drag edges to resize · click to open</span>
                </span>
              ),
            })
          }
          onMouseMove={(e) => !drag.current && setHover((h0) => (h0 ? { ...h0, x: e.clientX, y: e.clientY } : h0))}
          onMouseLeave={() => !drag.current && setHover(null)}
          {...dragHandlers(target, "move")}
        >
          <div className="pointer-events-none absolute inset-y-0 left-0" style={{ width: `${done ? 100 : progress}%`, background: alpha(color, 0.42) }} />
          {labelInside ? (
            <span
              className="pointer-events-none relative z-[1] flex min-w-0 flex-1 items-center gap-1 truncate px-1.5"
              style={{ marginLeft: Math.max(0, Math.min(scrollX - left, width - name.length * 6.4 - 44)) }}
            >
              {extra}
              <span className="truncate">{name}</span>
              <span className="ml-auto pl-1 tabular-nums opacity-70">{progress}%</span>
            </span>
          ) : null}
          {target.type !== "milestone" ? (
            <>
              <div
                className="absolute inset-y-0 left-0 z-[2] cursor-ew-resize opacity-0 group-hover/bar:opacity-100"
                style={{ width: handleW, background: alpha(color, 0.5) }}
                {...dragHandlers(target, "start")}
                aria-hidden
              />
              <div
                className="absolute inset-y-0 right-0 z-[2] cursor-ew-resize opacity-0 group-hover/bar:opacity-100"
                style={{ width: handleW, background: alpha(color, 0.5) }}
                {...dragHandlers(target, "end")}
                aria-hidden
              />
            </>
          ) : null}
        </div>
        {!labelInside && !clipEnd ? (
          <span
            className="pointer-events-none absolute flex items-center gap-1 whitespace-nowrap text-[11px] text-muted-foreground"
            style={
              left + Math.max(width, 3) + 6 + (name.length + 6) * 6.2 > totalW
                ? { right: totalW - left + 6, top: 0, height: ROW_H }
                : { left: left + Math.max(width, 3) + 6, top: 0, height: ROW_H }
            }
          >
            {extra}
            {name} <span className="tabular-nums opacity-70">{progress}%</span>
          </span>
        ) : null}
      </>
    );
  }

  function renderDiamond({ m, showLabel, size = 12 }: { m: GanttMilestone; showLabel: boolean; size?: number }) {
    const r = range(m.id, m.targetDate, m.targetDate);
    if (yearOf(r.start) !== year) return null;
    const cx = x(r.start) + ppd / 2;
    const color = MILESTONE_HEX[m.status];
    const target: DragTarget = { type: "milestone", id: m.id, name: m.name, start: m.targetDate, end: m.targetDate, m };
    return (
      <>
        <div
          role="button"
          tabIndex={0}
          aria-label={`Milestone ${m.name}, ${formatDate(r.start)}`}
          className={cn("absolute z-[3] cursor-grab touch-none rotate-45 rounded-[2px] border-2 border-background shadow", preview?.id === m.id && "ring-2 ring-primary")}
          style={{ left: cx - size / 2, top: (ROW_H - size) / 2, width: size, height: size, background: color }}
          onMouseEnter={(e) =>
            !drag.current &&
            setHover({
              x: e.clientX,
              y: e.clientY,
              content: (
                <span>
                  <b>◆ {m.name}</b>
                  <br />
                  {formatDate(r.start)} · {MILESTONE_STATUS_LABEL[m.status]}
                </span>
              ),
            })
          }
          onMouseLeave={() => !drag.current && setHover(null)}
          onKeyDown={(e) => e.key === "Enter" && openItem(target)}
          {...dragHandlers(target, "move")}
        />
        {showLabel ? (
          <span
            className="pointer-events-none absolute whitespace-nowrap text-[10px] font-medium text-muted-foreground"
            style={{ left: cx + size / 2 + 4, top: 0, lineHeight: `${ROW_H}px` }}
          >
            {m.name}
          </span>
        ) : null}
      </>
    );
  }

  // ── dependency arrows ────────────────────────────────────
  const depPaths = React.useMemo(() => {
    if (!showDeps) return [];
    const byId = new Map<string, GanttTask>();
    projects.forEach((p) => p.tasks.forEach((t) => (byId.set(t.id, t), t.children.forEach((c) => byId.set(c.id, c)))));
    const out: { id: string; d: string; conflict: boolean }[] = [];
    for (const dep of dependencies) {
      const ai = rowIndex.get(dep.predecessorId);
      const bi = rowIndex.get(dep.successorId);
      const a = byId.get(dep.predecessorId);
      const b = byId.get(dep.successorId);
      if (ai === undefined || bi === undefined || !a || !b) continue;
      const ar = range(a.id, a.startDate, a.dueDate);
      const br = range(b.id, b.startDate, b.dueDate);
      const x1 = x(ar.end) + ppd;
      const y1 = ai * ROW_H + ROW_H / 2;
      const x2 = x(br.start);
      const y2 = bi * ROW_H + ROW_H / 2;
      const conflict = br.start <= ar.end;
      let d: string;
      if (x2 - x1 >= 14) {
        const mx = x1 + 7;
        d = `M${x1},${y1} H${mx} V${y2} H${x2 - 1}`;
      } else {
        const midY = y1 + (y2 > y1 ? ROW_H / 2 : -ROW_H / 2);
        d = `M${x1},${y1} h7 V${midY} H${x2 - 8} V${y2} H${x2 - 1}`;
      }
      out.push({ id: dep.id, d, conflict });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dependencies, rowIndex, showDeps, projects, x, ppd, overrides, preview]);

  const presentCategories = categories.filter((c) => projects.some((p) => p.categoryId === c.id));
  const hiddenProjects = projects.filter((p) => hidden.has(p.id));
  const activeFilterCount = catFilter.size + statusFilter.size + prioFilter.size + (showCompleted ? 0 : 1);

  const toggleSet = <T,>(set: Set<T>, v: T, setter: (s: Set<T>) => void) => {
    const n = new Set(set);
    if (n.has(v)) n.delete(v);
    else n.add(v);
    setter(n);
  };

  // ── render ───────────────────────────────────────────────
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border bg-card" style={{ height: height ?? "calc(100vh - 9.5rem)" }}>
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        {!compact && onYearChange ? (
          <div className="flex items-center gap-0.5">
            <Button size="icon-sm" variant="ghost" onClick={() => onYearChange(year - 1)} aria-label="Previous year">
              <ChevronLeft />
            </Button>
            <span className="w-12 text-center text-sm font-semibold tabular-nums">{year}</span>
            <Button size="icon-sm" variant="ghost" onClick={() => onYearChange(year + 1)} aria-label="Next year">
              <ChevronRight />
            </Button>
          </div>
        ) : null}
        <Segmented
          value={view}
          onChange={(v) => applyView(v)}
          options={[
            { value: "year", label: "Year" },
            { value: "quarter", label: "Quarter" },
            { value: "month", label: "Month" },
            { value: "week", label: "Week" },
            { value: "day", label: "Day" },
          ]}
        />
        <div className="flex items-center">
          <Tooltip content="Previous period">
            <Button size="icon-sm" variant="ghost" onClick={() => step(-1)} aria-label="Previous period">
              <ChevronLeft />
            </Button>
          </Tooltip>
          <Button size="sm" variant="ghost" onClick={goToday}>
            <Crosshair /> Today
          </Button>
          <Tooltip content="Next period">
            <Button size="icon-sm" variant="ghost" onClick={() => step(1)} aria-label="Next period">
              <ChevronRight />
            </Button>
          </Tooltip>
        </div>
        <div className="flex items-center">
          <Tooltip content="Zoom out (Ctrl + scroll)">
            <Button size="icon-sm" variant="ghost" onClick={() => zoom(1 / 1.4)} aria-label="Zoom out" disabled={ppd <= MIN_PPD}>
              <ZoomOut />
            </Button>
          </Tooltip>
          <Tooltip content="Zoom in (Ctrl + scroll)">
            <Button size="icon-sm" variant="ghost" onClick={() => zoom(1.4)} aria-label="Zoom in" disabled={ppd >= MAX_PPD}>
              <ZoomIn />
            </Button>
          </Tooltip>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {!compact ? (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter timeline…"
                className="h-8 w-44 rounded-md border bg-background pl-7 pr-7 text-xs outline-none focus:border-ring"
                aria-label="Filter timeline"
              />
              {search ? (
                <button type="button" className="absolute right-1.5 top-1/2 -translate-y-1/2" onClick={() => setSearch("")} aria-label="Clear filter">
                  <X className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              ) : null}
            </div>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline">
                <Filter /> Filters {activeFilterCount ? <span className="rounded bg-primary px-1 text-[10px] text-primary-foreground">{activeFilterCount}</span> : null}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-60">
              {!compact ? (
                <>
                  <DropdownMenuLabel>Category</DropdownMenuLabel>
                  {presentCategories.map((c) => (
                    <DropdownMenuCheckboxItem key={c.id} checked={catFilter.has(c.id)} onCheckedChange={() => toggleSet(catFilter, c.id, setCatFilter)}>
                      <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: c.color }} />
                      {c.name}
                    </DropdownMenuCheckboxItem>
                  ))}
                  {projects.some((p) => !p.categoryId) ? (
                    <DropdownMenuCheckboxItem checked={catFilter.has("none")} onCheckedChange={() => toggleSet(catFilter, "none", setCatFilter)}>
                      No category
                    </DropdownMenuCheckboxItem>
                  ) : null}
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuLabel>Task status</DropdownMenuLabel>
              {TASK_STATUSES.map((s) => (
                <DropdownMenuCheckboxItem key={s} checked={statusFilter.has(s)} onCheckedChange={() => toggleSet(statusFilter, s, setStatusFilter)}>
                  <span className={cn("mr-1.5 inline-block h-2 w-2 rounded-full", STATUS_DOT[s])} />
                  {STATUS_LABEL[s]}
                </DropdownMenuCheckboxItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Priority</DropdownMenuLabel>
              {PRIORITIES.map((p) => (
                <DropdownMenuCheckboxItem key={p} checked={prioFilter.has(p)} onCheckedChange={() => toggleSet(prioFilter, p, setPrioFilter)}>
                  {PRIORITY_LABEL[p]}
                </DropdownMenuCheckboxItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuCheckboxItem
                checked={showCompleted}
                onCheckedChange={(v) => {
                  setShowCompleted(!!v);
                  persist({ showCompleted: !!v });
                }}
              >
                Show completed & cancelled
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={showMilestones}
                onCheckedChange={(v) => {
                  setShowMilestones(!!v);
                  persist({ showMilestones: !!v });
                }}
              >
                Show milestone rows
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={showDeps}
                onCheckedChange={(v) => {
                  setShowDeps(!!v);
                  persist({ showDeps: !!v });
                }}
              >
                Show dependency arrows
              </DropdownMenuCheckboxItem>
              {activeFilterCount ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => {
                      setCatFilter(new Set());
                      setStatusFilter(new Set());
                      setPrioFilter(new Set());
                      setShowCompleted(true);
                    }}
                  >
                    <X /> Clear filters
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
          {!compact && hiddenProjects.length ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline">
                  <EyeOff /> {hiddenProjects.length} hidden
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-64">
                <DropdownMenuLabel>Hidden projects</DropdownMenuLabel>
                {hiddenProjects.map((p) => (
                  <DropdownMenuItem key={p.id} onSelect={() => toggleHidden(p.id)}>
                    <Eye /> {p.name}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    setHidden(new Set());
                    persist({ hidden: [] });
                  }}
                >
                  Show all
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          <Tooltip content="Expand all">
            <Button size="icon-sm" variant="ghost" onClick={expandAll} aria-label="Expand all">
              <ChevronsUpDown />
            </Button>
          </Tooltip>
          <Tooltip content="Collapse all">
            <Button size="icon-sm" variant="ghost" onClick={collapseAll} aria-label="Collapse all">
              <ChevronsDownUp />
            </Button>
          </Tooltip>
        </div>
      </div>

      {/* chart */}
      <div ref={scrollRef} className="relative flex-1 overflow-auto scrollbar-thin" onScroll={(e) => {
          if (hover && !drag.current) setHover(null);
          const sl = e.currentTarget.scrollLeft;
          if (scrollRaf.current === null)
            scrollRaf.current = requestAnimationFrame(() => {
              scrollRaf.current = null;
              setScrollX(sl);
            });
        }}>
        <div className="relative" style={{ width: leftW + totalW, minHeight: "100%" }}>
          {/* header */}
          <div className="sticky top-0 z-20 flex border-b bg-card" style={{ height: headerH }}>
            <div
              className="sticky left-0 z-30 flex shrink-0 items-end justify-between border-r bg-card px-3 pb-1 text-[11px] font-medium text-muted-foreground"
              style={{ width: leftW }}
            >
              <span>{compact ? "Tasks" : "Projects & tasks"}</span>
              <span>Progress</span>
            </div>
            <div className="relative shrink-0" style={{ width: totalW }}>
              {headerRows.map((kind, ri) => {
                const top = ri * HEADER_ROW_H;
                const cells =
                  kind === "q"
                    ? header.quarters
                    : kind === "m"
                      ? header.months
                      : kind === "w"
                        ? header.weeks
                        : header.days.map((d) => ({ key: d.key, left: d.left, width: ppd, label: d.label }));
                return (
                  <div key={kind} className="absolute inset-x-0" style={{ top, height: HEADER_ROW_H }}>
                    {cells.map((c) => {
                      const isToday = kind === "d" && c.key === today;
                      const weekend = kind === "d" && "key" in c && (weekdayOf(c.key as string) === 0 || weekdayOf(c.key as string) === 6);
                      return (
                        <div
                          key={c.key}
                          className={cn(
                            "absolute top-0 flex h-full items-center overflow-hidden whitespace-nowrap border-l px-1 text-[11px]",
                            kind === "q" || kind === "m" ? "font-semibold text-foreground" : "text-muted-foreground",
                            kind === "d" && "justify-center px-0",
                            weekend && "bg-[hsl(var(--gantt-weekend))]",
                            isToday && "bg-primary font-semibold text-primary-foreground",
                            ri < headerRows.length - 1 && "border-b",
                          )}
                          style={{ left: c.left, width: c.width }}
                          title={c.label}
                        >
                          {c.label}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
              {todayInYear ? (
                <div className="absolute bottom-0 z-10 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-red-500" style={{ left: x(today) + ppd / 2 }} />
              ) : null}
            </div>
          </div>

          {/* body */}
          <div className="relative" style={{ height: Math.max(bodyH, 120) }}>
            {/* grid layer */}
            <div className="pointer-events-none absolute top-0" style={{ left: leftW, width: totalW, height: "100%" }}>
              {weekendBlocks.map((i) => (
                <div key={i} className="absolute inset-y-0 bg-[hsl(var(--gantt-weekend))]" style={{ left: i * ppd, width: ppd }} />
              ))}
              {ppd >= 12
                ? header.days.map((d) => (
                    <div key={d.key} className="absolute inset-y-0 border-l border-[hsl(var(--gantt-grid))]" style={{ left: d.left }} />
                  ))
                : header.weeks.map((w) => (
                    <div key={w.key} className="absolute inset-y-0 border-l border-dashed border-[hsl(var(--gantt-grid))]" style={{ left: w.left }} />
                  ))}
              {header.months.map((m) => (
                <div key={m.key} className="absolute inset-y-0 border-l border-border" style={{ left: m.left }} />
              ))}
              {header.quarters.map((qq) => (
                <div key={qq.key} className="absolute inset-y-0 border-l-2 border-border" style={{ left: qq.left }} />
              ))}
              {todayInYear ? (
                <div className="absolute inset-y-0 z-[5] w-0.5 bg-red-500/80" style={{ left: x(today) + ppd / 2 - 1 }} />
              ) : null}
            </div>

            {/* dependency arrows */}
            {depPaths.length ? (
              <svg className="pointer-events-none absolute top-0 z-[4]" style={{ left: leftW, width: totalW, height: bodyH }} aria-hidden>
                <defs>
                  <marker id={`arrow-${storageKey}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M0,0 L8,4 L0,8 z" fill="currentColor" />
                  </marker>
                </defs>
                {depPaths.map((p) => (
                  <path
                    key={p.id}
                    d={p.d}
                    fill="none"
                    strokeWidth={1.25}
                    className={p.conflict ? "text-red-500" : "text-muted-foreground/70"}
                    stroke="currentColor"
                    markerEnd={`url(#arrow-${storageKey})`}
                  />
                ))}
              </svg>
            ) : null}

            {rows.length === 0 ? (
              <div className="absolute inset-0 flex items-center justify-center p-6 text-sm text-muted-foreground" style={{ left: 0, width: leftW + Math.min(totalW, availW) }}>
                {projects.length === 0 ? (
                  <div className="text-center">
                    <p className="font-medium text-foreground">Nothing scheduled in {year} yet</p>
                    <p className="text-xs">Create a project to see it on the timeline.</p>
                  </div>
                ) : (
                  "No items match the current filters."
                )}
              </div>
            ) : null}

            {rows.map((row, i) => (
              <div key={row.key} className="group/row absolute flex hover:bg-accent/30" style={{ top: i * ROW_H, height: ROW_H, width: leftW + totalW }}>
                {/* left cell */}
                <div
                  className={cn(
                    "sticky left-0 z-10 flex shrink-0 items-center gap-1.5 border-b border-r bg-card pr-2 group-hover/row:bg-accent",
                    row.kind === "project" && "bg-muted/40 font-semibold",
                  )}
                  style={{ width: leftW, paddingLeft: row.kind === "project" ? 8 : row.kind === "milestones" ? 30 : row.depth === 1 ? 22 : 40 }}
                >
                  {row.kind === "project" ? (
                    <ProjectLabel
                      row={row}
                      open={expanded.has(row.p.id) || (q.length > 0 && row.matchCount > 0)}
                      onToggle={() => toggleExpand(row.p.id)}
                      onHide={compact ? undefined : () => toggleHidden(row.p.id)}
                      onOpen={() => router.push(`/projects/${row.p.id}`)}
                      onAddTask={() => newTask({ projectId: row.p.id, openAfterCreate: true })}
                    />
                  ) : row.kind === "milestones" ? (
                    <div className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-muted-foreground">
                      <Flag className="h-3.5 w-3.5" style={{ color: MILESTONE_HEX.PENDING }} />
                      Milestones <span className="opacity-60">({row.p.milestones.length})</span>
                      <button
                        type="button"
                        onClick={() => newMilestone({ projectId: row.p.id })}
                        className="ml-auto rounded p-0.5 opacity-0 hover:bg-background group-hover/row:opacity-100"
                        aria-label="Add milestone"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <TaskLabel row={row} open={expanded.has(row.t.id)} onToggle={() => toggleExpand(row.t.id)} onOpen={() => openTask(row.t.id)} today={today} />
                  )}
                </div>
                {/* timeline cell */}
                <div
                  className="relative shrink-0 border-b border-[hsl(var(--gantt-grid))]"
                  style={{ width: totalW }}
                  onDoubleClick={(e) => {
                    if (e.target !== e.currentTarget) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const d = dateAtX(e.clientX - rect.left);
                    if (row.kind === "milestones") newMilestone({ projectId: row.p.id, targetDate: d });
                    else
                      newTask({
                        projectId: row.p.id,
                        parentId: row.kind === "task" && row.depth === 1 ? row.t.id : undefined,
                        startDate: d,
                        dueDate: addDays(d, 4),
                        openAfterCreate: true,
                      });
                  }}
                  title={row.kind === "milestones" ? "Double-click to add a milestone" : "Double-click empty space to add a task"}
                >
                  {row.kind === "project" ? (
                    <>
                      {renderBar({
                        id: row.p.id,
                        name: row.p.name,
                        start: row.p.startDate,
                        end: row.p.endDate,
                        color: row.p.color,
                        progress: row.p.progress,
                        status: row.p.status,
                        level: 0,
                        target: { type: "project", id: row.p.id, name: row.p.name, start: row.p.startDate, end: row.p.endDate, p: row.p },
                      })}
                      {(() => {
                        const r = range(row.p.id, row.p.startDate, row.p.endDate);
                        if (yearOf(r.end) !== year) return null;
                        const late = r.end < today && row.p.status !== "COMPLETED" && row.p.status !== "CANCELLED";
                        return (
                          <Flag
                            className="pointer-events-none absolute z-[3] h-3 w-3"
                            style={{ left: x(r.end) + ppd - 1, top: 2, color: late ? "#ef4444" : row.p.color }}
                            fill={late ? "#ef4444" : row.p.color}
                            aria-hidden
                          />
                        );
                      })()}
                      {!expanded.has(row.p.id) || !showMilestones
                        ? row.p.milestones.map((m) => <React.Fragment key={m.id}>{renderDiamond({ m, showLabel: false, size: 10 })}</React.Fragment>)
                        : null}
                    </>
                  ) : row.kind === "milestones" ? (
                    row.p.milestones.map((m) => <React.Fragment key={m.id}>{renderDiamond({ m, showLabel: ppd >= 2.5 })}</React.Fragment>)
                  ) : (
                    renderBar({
                      id: row.t.id,
                      name: row.t.name,
                      start: row.t.startDate,
                      end: row.t.dueDate,
                      color: row.p.color,
                      progress: row.t.progress,
                      status: row.t.status,
                      level: row.depth,
                      target: { type: "task", id: row.t.id, name: row.t.name, start: row.t.startDate, end: row.t.dueDate, t: row.t },
                      extra: row.t.recurring ? <Repeat className="h-3 w-3 shrink-0 opacity-70" /> : undefined,
                    })
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-3 py-1.5 text-[11px] text-muted-foreground">
        {presentCategories.slice(0, 8).map((c) => (
          <span key={c.id} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: c.color }} /> {c.name}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rotate-45 rounded-[2px]" style={{ background: MILESTONE_HEX.PENDING }} /> Milestone
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-0.5 bg-red-500" /> Today
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-3 rounded-sm ring-1 ring-red-500" /> Overdue
        </span>
        <span className="flex items-center gap-1.5">
          <GitBranch className="h-3 w-3" /> Dependency
        </span>
        <span className="ml-auto hidden lg:inline">Drag bars to reschedule · drag edges to resize · Ctrl + scroll to zoom · double-click to add</span>
      </div>

      {hover ? (
        <div
          className="pointer-events-none fixed z-[70] max-w-xs rounded-md bg-foreground px-2.5 py-1.5 text-xs text-background shadow-lg"
          style={{ left: Math.min(hover.x + 14, typeof window !== "undefined" ? window.innerWidth - 260 : hover.x), top: hover.y + 16 }}
        >
          {hover.content}
        </div>
      ) : null}
    </div>
  );
}

function ProjectLabel({
  row,
  open,
  onToggle,
  onHide,
  onOpen,
  onAddTask,
}: {
  row: Extract<Row, { kind: "project" }>;
  open: boolean;
  onToggle: () => void;
  onHide?: () => void;
  onOpen: () => void;
  onAddTask: () => void;
}) {
  const p = row.p;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <button type="button" onClick={onToggle} className="rounded p-0.5 hover:bg-background" aria-label={open ? "Collapse" : "Expand"} aria-expanded={open}>
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
      </button>
      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
      <button type="button" onClick={onOpen} className="min-w-0 truncate text-left text-[13px] hover:underline" title={`${p.code} · ${p.name}`}>
        {p.name}
      </button>
      {p.isSample ? <SampleBadge className="hidden xl:inline-flex" /> : null}
      <span className="ml-auto flex shrink-0 items-center gap-1">
        <button type="button" onClick={onAddTask} className="rounded p-0.5 opacity-0 hover:bg-background group-hover/row:opacity-100" aria-label="Add task">
          <Plus className="h-3.5 w-3.5" />
        </button>
        {onHide ? (
          <button type="button" onClick={onHide} className="rounded p-0.5 opacity-0 hover:bg-background group-hover/row:opacity-100" aria-label="Hide project">
            <EyeOff className="h-3.5 w-3.5" />
          </button>
        ) : null}
        <span className="w-8 text-right text-[11px] font-medium tabular-nums text-muted-foreground">{p.progress}%</span>
      </span>
    </div>
  );
}

function TaskLabel({
  row,
  open,
  onToggle,
  onOpen,
  today,
}: {
  row: Extract<Row, { kind: "task" }>;
  open: boolean;
  onToggle: () => void;
  onOpen: () => void;
  today: ISODate;
}) {
  const t = row.t;
  const overdue = t.status !== "COMPLETED" && t.status !== "CANCELLED" && t.dueDate < today;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5 text-xs">
      {row.hasChildren ? (
        <button type="button" onClick={onToggle} className="-ml-4 rounded p-0.5 hover:bg-background" aria-label={open ? "Collapse" : "Expand"} aria-expanded={open}>
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </button>
      ) : null}
      <span className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_DOT[t.status])} title={STATUS_LABEL[t.status]} />
      <button
        type="button"
        onClick={onOpen}
        className={cn("min-w-0 truncate text-left hover:underline", t.status === "COMPLETED" && "text-muted-foreground line-through", row.depth === 2 && "text-muted-foreground")}
        title={t.name}
      >
        {t.name}
      </button>
      {overdue ? <CircleAlert className="h-3 w-3 shrink-0 text-red-500" aria-label="Overdue" /> : null}
      {t.recurring ? <Repeat className="h-3 w-3 shrink-0 text-muted-foreground" aria-label="Recurring" /> : null}
      <span className="ml-auto shrink-0 text-[11px] tabular-nums text-muted-foreground">{t.progress}%</span>
    </div>
  );
}
