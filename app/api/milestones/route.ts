import { prisma } from "@/lib/prisma";
import { json, notFound, readJson, withAuth } from "@/lib/api";
import { milestoneCreateSchema } from "@/lib/validation";
import { listMilestones, milestoneInclude, toMilestoneDTO } from "@/lib/queries";
import { todayISO } from "@/lib/dates";

const asDate = (s: string) => new Date(`${s}T00:00:00.000Z`);

export const GET = withAuth(async (req, { user }) => {
  const projectId = new URL(req.url).searchParams.get("projectId");
  return json(await listMilestones(user, projectId ? { projectId } : {}));
});

export const POST = withAuth(async (req, { user }) => {
  const body = milestoneCreateSchema.parse(await readJson(req));
  const project = await prisma.project.findFirst({ where: { id: body.projectId, ownerId: user.id }, select: { id: true } });
  if (!project) throw notFound("Project");
  const completion =
    body.completionDate ?? (body.status === "ACHIEVED" ? todayISO(user.timezone) : null);
  const m = await prisma.milestone.create({
    data: {
      projectId: project.id,
      name: body.name,
      description: body.description ?? null,
      targetDate: asDate(body.targetDate),
      status: body.status,
      completionDate: completion ? asDate(completion) : null,
      notes: body.notes ?? null,
    },
    include: milestoneInclude,
  });
  return json(toMilestoneDTO(m), 201);
});
