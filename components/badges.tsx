import { Flag } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  MILESTONE_STATUS_LABEL,
  MILESTONE_STYLE,
  PRIORITY_HEX,
  PRIORITY_LABEL,
  PRIORITY_STYLE,
  STATUS_DOT,
  STATUS_LABEL,
  STATUS_STYLE,
  type MilestoneStatusValue,
  type PriorityValue,
  type ProjectStatusValue,
  type TaskStatusValue,
} from "@/lib/constants";

const base = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap";

export function StatusBadge({ status, className }: { status: TaskStatusValue | ProjectStatusValue; className?: string }) {
  return (
    <span className={cn(base, STATUS_STYLE[status], className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", STATUS_DOT[status])} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function PriorityBadge({ priority, className }: { priority: PriorityValue; className?: string }) {
  return <span className={cn(base, PRIORITY_STYLE[priority], className)}>{PRIORITY_LABEL[priority]}</span>;
}

export function PriorityFlag({ priority, className }: { priority: PriorityValue; className?: string }) {
  return (
    <Flag
      className={cn("h-3.5 w-3.5 shrink-0", className)}
      style={{ color: PRIORITY_HEX[priority] }}
      fill={priority === "CRITICAL" || priority === "HIGH" ? PRIORITY_HEX[priority] : "none"}
      aria-label={`${PRIORITY_LABEL[priority]} priority`}
    />
  );
}

export function MilestoneBadge({ status, className }: { status: MilestoneStatusValue; className?: string }) {
  return <span className={cn(base, MILESTONE_STYLE[status], className)}>{MILESTONE_STATUS_LABEL[status]}</span>;
}

export function SampleBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded px-1.5 py-px text-[9px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
        className,
      )}
      title="Sample data — remove it in Settings"
    >
      Sample
    </span>
  );
}

export function ColorDot({ color, className }: { color: string; className?: string }) {
  return <span className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-full", className)} style={{ background: color }} />;
}

export function TagChip({ name, color, className }: { name: string; color: string; className?: string }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-px text-[11px] text-muted-foreground", className)}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {name}
    </span>
  );
}
