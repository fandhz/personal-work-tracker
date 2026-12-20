import { prisma } from "@/lib/prisma";
import { json, notFound, readJson, withAuth } from "@/lib/api";
import { shiftSchema } from "@/lib/validation";
import { shiftProject } from "@/lib/task-service";

/** Moves a project together with all of its tasks and milestones by N days. */
export const POST = withAuth<{ id: string }>(async (req, { user, params }) => {
  const { days } = shiftSchema.parse(await readJson(req));
  const project = await prisma.project.findFirst({ where: { id: params.id, ownerId: user.id }, select: { id: true } });
  if (!project) throw notFound("Project");
  await prisma.$transaction((tx) => shiftProject(tx, project.id, days));
  return json({ ok: true, days });
});
