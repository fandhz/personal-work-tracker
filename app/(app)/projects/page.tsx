import { requirePageUser } from "@/lib/session";
import { listCategories, listProjects } from "@/lib/queries";
import { ProjectsView } from "./projects-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const user = await requirePageUser();
  const [projects, categories] = await Promise.all([listProjects(user, { includeArchived: true }), listCategories(user.id)]);
  return <ProjectsView projects={projects} categories={categories} />;
}
