import type {
  MilestoneStatusValue,
  NoteTypeValue,
  PriorityValue,
  ProjectStatusValue,
  RecurrenceFrequencyValue,
  TaskStatusValue,
} from "./constants";
import type { ISODate } from "./dates";

export interface CategoryDTO {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
  projectCount?: number;
}

export interface TagDTO {
  id: string;
  name: string;
  color: string;
  taskCount?: number;
}

export interface ProjectDTO {
  id: string;
  code: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  categoryName: string | null;
  color: string;
  customColor: string | null;
  startDate: ISODate;
  endDate: ISODate;
  priority: PriorityValue;
  status: ProjectStatusValue;
  progress: number;
  autoProgress: boolean;
  expectedOutcome: string | null;
  budget: number | null;
  notes: string | null;
  isSample: boolean;
  archived: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  taskCount: number;
  completedTaskCount: number;
  overdueTaskCount: number;
  milestoneCount: number;
}

export interface RecurrenceDTO {
  frequency: RecurrenceFrequencyValue;
  interval: number;
  daysOfWeek: number[];
  endDate: ISODate | null;
  count: number | null;
  occurrenceIndex: number;
  anchorDay?: number | null;
}

export interface TaskDTO {
  id: string;
  projectId: string;
  projectName: string;
  projectCode: string;
  projectColor: string;
  categoryId: string | null;
  categoryName: string | null;
  parentId: string | null;
  parentName: string | null;
  name: string;
  description: string | null;
  startDate: ISODate;
  dueDate: ISODate;
  priority: PriorityValue;
  status: TaskStatusValue;
  progress: number;
  estimatedHours: number | null;
  actualHours: number | null;
  notes: string | null;
  reminderDaysBefore: number | null;
  isSample: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  tags: TagDTO[];
  subtaskCount: number;
  subtaskDoneCount: number;
  checklistTotal: number;
  checklistDone: number;
  recurrence: RecurrenceDTO | null;
}

export interface ChecklistItemDTO {
  id: string;
  text: string;
  done: boolean;
  sortOrder: number;
}

export interface DependencyDTO {
  id: string;
  type: "FINISH_TO_START" | "START_TO_START" | "FINISH_TO_FINISH";
  task: { id: string; name: string; status: TaskStatusValue; startDate: ISODate; dueDate: ISODate };
}

export interface CommentDTO {
  id: string;
  body: string;
  authorName: string;
  createdAt: string;
}

export interface AttachmentDTO {
  id: string;
  kind: "FILE" | "LINK";
  name: string;
  url: string | null;
  mimeType: string | null;
  size: number | null;
  createdAt: string;
}

export interface NoteDTO {
  id: string;
  title: string;
  content: string;
  type: NoteTypeValue;
  pinned: boolean;
  projectId: string | null;
  projectName: string | null;
  taskId: string | null;
  taskName: string | null;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDetailDTO extends TaskDTO {
  subtasks: TaskDTO[];
  checklist: ChecklistItemDTO[];
  predecessors: DependencyDTO[];
  successors: DependencyDTO[];
  comments: CommentDTO[];
  attachments: AttachmentDTO[];
  notesList: NoteDTO[];
}

export interface MilestoneDTO {
  id: string;
  projectId: string;
  projectName: string;
  projectCode: string;
  projectColor: string;
  name: string;
  description: string | null;
  targetDate: ISODate;
  status: MilestoneStatusValue;
  completionDate: ISODate | null;
  notes: string | null;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectOption {
  id: string;
  name: string;
  code: string;
  color: string;
  startDate: ISODate;
  endDate: ISODate;
}

export interface ReminderDTO {
  id: string;
  name: string;
  projectName: string;
  dueDate: ISODate;
  kind: "overdue" | "due-today" | "upcoming";
  daysLeft: number;
}

export interface UserSettingsDTO {
  id: string;
  name: string;
  email: string;
  timezone: string;
  timelineYear: number;
  weekStartsOn: number;
  weeklyCapacityHours: number;
  maxActiveTasks: number;
}

// ── Timeline ────────────────────────────────────────────────
export interface GanttTask {
  id: string;
  projectId: string;
  parentId: string | null;
  name: string;
  status: TaskStatusValue;
  priority: PriorityValue;
  progress: number;
  startDate: ISODate;
  dueDate: ISODate;
  recurring: boolean;
  checklistDone: number;
  checklistTotal: number;
  children: GanttTask[];
}

export interface GanttMilestone {
  id: string;
  projectId: string;
  name: string;
  targetDate: ISODate;
  status: MilestoneStatusValue;
}

export interface GanttProject {
  id: string;
  code: string;
  name: string;
  color: string;
  categoryId: string | null;
  categoryName: string | null;
  status: ProjectStatusValue;
  priority: PriorityValue;
  progress: number;
  startDate: ISODate;
  endDate: ISODate;
  isSample: boolean;
  tasks: GanttTask[];
  milestones: GanttMilestone[];
}

export interface GanttDependency {
  id: string;
  predecessorId: string;
  successorId: string;
}
