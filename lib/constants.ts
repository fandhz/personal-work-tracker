export const PRIORITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
export type PriorityValue = (typeof PRIORITIES)[number];

export const PROJECT_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"] as const;
export type ProjectStatusValue = (typeof PROJECT_STATUSES)[number];

export const TASK_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "WAITING", "ON_HOLD", "COMPLETED", "CANCELLED"] as const;
export type TaskStatusValue = (typeof TASK_STATUSES)[number];

export const MILESTONE_STATUSES = ["PENDING", "ACHIEVED", "MISSED", "CANCELLED"] as const;
export type MilestoneStatusValue = (typeof MILESTONE_STATUSES)[number];

export const NOTE_TYPES = ["GENERAL", "MEETING", "IDEA", "DECISION", "FOLLOW_UP", "IMPORTANT", "LINK"] as const;
export type NoteTypeValue = (typeof NOTE_TYPES)[number];

export const RECURRENCE_FREQUENCIES = ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"] as const;
export type RecurrenceFrequencyValue = (typeof RECURRENCE_FREQUENCIES)[number];

export const PRIORITY_LABEL: Record<PriorityValue, string> = {
  CRITICAL: "Critical",
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};
export const PRIORITY_RANK: Record<PriorityValue, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

export const STATUS_LABEL: Record<TaskStatusValue | ProjectStatusValue, string> = {
  NOT_STARTED: "Not Started",
  IN_PROGRESS: "In Progress",
  WAITING: "Waiting",
  ON_HOLD: "On Hold",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const MILESTONE_STATUS_LABEL: Record<MilestoneStatusValue, string> = {
  PENDING: "Pending",
  ACHIEVED: "Achieved",
  MISSED: "Missed",
  CANCELLED: "Cancelled",
};

export const NOTE_TYPE_LABEL: Record<NoteTypeValue, string> = {
  GENERAL: "General Notes",
  MEETING: "Meeting Notes",
  IDEA: "Ideas",
  DECISION: "Decisions",
  FOLLOW_UP: "Follow-up Actions",
  IMPORTANT: "Important Information",
  LINK: "Links & References",
};

export const RECURRENCE_LABEL: Record<RecurrenceFrequencyValue, string> = {
  DAILY: "Daily",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  YEARLY: "Yearly",
};

/** Tailwind classes for badges — consistent color coding across the app */
export const STATUS_STYLE: Record<TaskStatusValue | ProjectStatusValue, string> = {
  NOT_STARTED: "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
  IN_PROGRESS: "bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:ring-blue-900",
  WAITING: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-900",
  ON_HOLD: "bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:ring-orange-900",
  COMPLETED: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900",
  CANCELLED: "bg-zinc-100 text-zinc-500 ring-zinc-200 line-through dark:bg-zinc-900 dark:text-zinc-500 dark:ring-zinc-800",
};

export const STATUS_DOT: Record<TaskStatusValue | ProjectStatusValue, string> = {
  NOT_STARTED: "bg-slate-400",
  IN_PROGRESS: "bg-blue-500",
  WAITING: "bg-amber-500",
  ON_HOLD: "bg-orange-500",
  COMPLETED: "bg-emerald-500",
  CANCELLED: "bg-zinc-400",
};

/** Hex colors for charts */
export const STATUS_HEX: Record<TaskStatusValue | ProjectStatusValue, string> = {
  NOT_STARTED: "#94a3b8",
  IN_PROGRESS: "#3b82f6",
  WAITING: "#f59e0b",
  ON_HOLD: "#f97316",
  COMPLETED: "#10b981",
  CANCELLED: "#a1a1aa",
};

export const PRIORITY_STYLE: Record<PriorityValue, string> = {
  CRITICAL: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-950 dark:text-red-300 dark:ring-red-900",
  HIGH: "bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:ring-orange-900",
  MEDIUM: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:ring-sky-900",
  LOW: "bg-slate-50 text-slate-600 ring-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:ring-slate-800",
};

export const PRIORITY_HEX: Record<PriorityValue, string> = {
  CRITICAL: "#dc2626",
  HIGH: "#f97316",
  MEDIUM: "#0ea5e9",
  LOW: "#94a3b8",
};

export const MILESTONE_STYLE: Record<MilestoneStatusValue, string> = {
  PENDING: "bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950 dark:text-violet-300 dark:ring-violet-900",
  ACHIEVED: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900",
  MISSED: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-950 dark:text-red-300 dark:ring-red-900",
  CANCELLED: "bg-zinc-100 text-zinc-500 ring-zinc-200 dark:bg-zinc-900 dark:text-zinc-500 dark:ring-zinc-800",
};

export const MILESTONE_HEX: Record<MilestoneStatusValue, string> = {
  PENDING: "#8b5cf6",
  ACHIEVED: "#10b981",
  MISSED: "#ef4444",
  CANCELLED: "#a1a1aa",
};

export const DEFAULT_CATEGORIES: { name: string; color: string }[] = [
  { name: "Professional Work", color: "#4f46e5" },
  { name: "Personal Development", color: "#0891b2" },
  { name: "Business", color: "#059669" },
  { name: "Learning", color: "#7c3aed" },
  { name: "Administration", color: "#d97706" },
  { name: "Personal Goals", color: "#db2777" },
  { name: "Others", color: "#64748b" },
];

export const COLOR_SWATCHES = [
  "#4f46e5", "#2563eb", "#0891b2", "#0d9488", "#059669", "#65a30d",
  "#d97706", "#ea580c", "#dc2626", "#db2777", "#7c3aed", "#64748b",
];

export const DONE_TASK_STATUSES: TaskStatusValue[] = ["COMPLETED", "CANCELLED"];
export const DONE_PROJECT_STATUSES: ProjectStatusValue[] = ["COMPLETED", "CANCELLED"];

export const WORKLOAD_LEVELS = [
  { key: "LOW", label: "Low Workload", max: 0.5, color: "#94a3b8", className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
  { key: "NORMAL", label: "Normal Workload", max: 0.85, color: "#10b981", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" },
  { key: "HIGH", label: "High Workload", max: 1.1, color: "#f59e0b", className: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
  { key: "OVERLOADED", label: "Overloaded", max: Infinity, color: "#ef4444", className: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" },
] as const;
export type WorkloadLevelKey = (typeof WORKLOAD_LEVELS)[number]["key"];

export function workloadLevel(ratio: number) {
  return WORKLOAD_LEVELS.find((l) => ratio <= l.max) ?? WORKLOAD_LEVELS[3];
}

/** Number of deadlines in a single week that triggers a "deadline cluster" warning */
export const DEADLINE_CLUSTER_THRESHOLD = 5;
