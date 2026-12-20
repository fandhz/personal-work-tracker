import { requirePageUser } from "@/lib/session";
import { listMilestones, listProjects, listTasks } from "@/lib/queries";
import { CalendarView } from "@/components/calendar/calendar-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calendar" };

export default async function CalendarPage() {
  const user = await requirePageUser();
  const [tasks, milestones, projects] = await Promise.all([listTasks(user), listMilestones(user), listProjects(user)]);
  return (
    <div>
      <div className="mb-3">
        <h1 className="text-xl font-semibold tracking-tight">Calendar</h1>
        <p className="text-sm text-muted-foreground">Projects, tasks, deadlines, milestones and recurring work — click a day to plan it, “+” to add a task.</p>
      </div>
      <CalendarView tasks={tasks} milestones={milestones} projects={projects} />
    </div>
  );
}
