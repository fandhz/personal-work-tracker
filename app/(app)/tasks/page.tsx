import { requirePageUser } from "@/lib/session";
import { listTasks } from "@/lib/queries";
import { TasksView, type TaskFilters } from "./tasks-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tasks" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const tasks = await listTasks(user);
  const initial: Partial<TaskFilters> = {
    status: sp.status ?? "",
    due: sp.due ?? "",
    projectId: sp.project ?? "",
    priority: sp.priority ?? "",
    q: sp.q ?? "",
  };
  return <TasksView tasks={tasks} initial={initial} />;
}
