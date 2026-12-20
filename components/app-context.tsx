"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { CategoryDTO, MilestoneDTO, ProjectDTO, ProjectOption, TagDTO, UserSettingsDTO } from "@/lib/types";
import type { ISODate } from "@/lib/dates";
import { ProjectFormDialog } from "./projects/project-form-dialog";
import { TaskFormDialog, type TaskFormDefaults } from "./tasks/task-form-dialog";
import { MilestoneFormDialog, type MilestoneFormDefaults } from "./milestones/milestone-form-dialog";
import { TaskDrawer } from "./tasks/task-drawer";
import { ConfirmDialog, type ConfirmOptions } from "./confirm-dialog";

export interface AppData {
  user: UserSettingsDTO;
  today: ISODate;
  projects: ProjectOption[];
  categories: CategoryDTO[];
  tags: TagDTO[];
}

interface AppActions {
  openTask: (id: string) => void;
  newTask: (defaults?: TaskFormDefaults) => void;
  newProject: () => void;
  editProject: (p: ProjectDTO) => void;
  newMilestone: (defaults?: MilestoneFormDefaults) => void;
  editMilestone: (m: MilestoneDTO) => void;
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  refresh: () => void;
}

const AppContext = React.createContext<(AppData & AppActions) | null>(null);

export function useApp() {
  const ctx = React.useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}

export function AppProvider({ data, children }: { data: AppData; children: React.ReactNode }) {
  const router = useRouter();
  const [taskId, setTaskId] = React.useState<string | null>(null);
  const [taskForm, setTaskForm] = React.useState<{ open: boolean; defaults?: TaskFormDefaults }>({ open: false });
  const [projectForm, setProjectForm] = React.useState<{ open: boolean; project?: ProjectDTO }>({ open: false });
  const [milestoneForm, setMilestoneForm] = React.useState<{
    open: boolean;
    milestone?: MilestoneDTO;
    defaults?: MilestoneFormDefaults;
  }>({ open: false });
  const [confirmState, setConfirmState] = React.useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);

  const refresh = React.useCallback(() => router.refresh(), [router]);

  const value = React.useMemo<AppData & AppActions>(
    () => ({
      ...data,
      openTask: (id) => setTaskId(id),
      newTask: (defaults) => setTaskForm({ open: true, defaults }),
      newProject: () => setProjectForm({ open: true }),
      editProject: (project) => setProjectForm({ open: true, project }),
      newMilestone: (defaults) => setMilestoneForm({ open: true, defaults }),
      editMilestone: (milestone) => setMilestoneForm({ open: true, milestone }),
      confirm: (opts) => new Promise<boolean>((resolve) => setConfirmState({ ...opts, resolve })),
      refresh,
    }),
    [data, refresh],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <TaskDrawer taskId={taskId} onOpenTask={setTaskId} onClose={() => setTaskId(null)} />
      <TaskFormDialog
        open={taskForm.open}
        defaults={taskForm.defaults}
        onOpenChange={(open) => setTaskForm((s) => ({ ...s, open }))}
        onCreated={(id) => {
          refresh();
          if (taskForm.defaults?.openAfterCreate) setTaskId(id);
        }}
      />
      <ProjectFormDialog
        open={projectForm.open}
        project={projectForm.project}
        onOpenChange={(open) => setProjectForm((s) => ({ ...s, open }))}
        onSaved={(id, created) => {
          refresh();
          if (created) router.push(`/projects/${id}`);
        }}
      />
      <MilestoneFormDialog
        open={milestoneForm.open}
        milestone={milestoneForm.milestone}
        defaults={milestoneForm.defaults}
        onOpenChange={(open) => setMilestoneForm((s) => ({ ...s, open }))}
        onSaved={refresh}
      />
      <ConfirmDialog
        state={confirmState}
        onClose={(result) => {
          confirmState?.resolve(result);
          setConfirmState(null);
        }}
      />
    </AppContext.Provider>
  );
}
