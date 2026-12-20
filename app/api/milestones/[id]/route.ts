import { prisma } from "@/lib/prisma";
import { HttpError, json, notFound, readJson, withAuth } from "@/lib/api";
import { milestoneUpdateSchema } from "@/lib/validation";
import { milestoneInclude, toMilestoneDTO } from "@/lib/queries";
import { todayISO } from "@/lib/dates";
import type { Prisma } from "@prisma/client";

const asDate = (s: string) => new Date(`${s}T00:00:00.000Z`);

async function findOwned(id: string, userId: string) {
  return prisma.milestone.findFirst({ where: { id, project: { ownerId: userId } } });
}

export const PATCH = withAuth<{ id: string }>(async (req, { user, params }) => {
  const body = milestoneUpdateSchema.parse(await readJson(req));
  const current = await findOwned(params.id, user.id);
  if (!current) throw notFound("Milestone");
  const data: Prisma.MilestoneUpdateInput = {
    name: body.name,
    description: body.description,
    targetDate: body.targetDate ? asDate(body.targetDate) : undefined,
    status: body.status,
    notes: body.notes,
  };
  if (body.projectId && body.projectId !== current.projectId) {
    const p = await prisma.project.findFirst({ where: { id: body.projectId, ownerId: user.id }, select: { id: true } });
    if (!p) throw new HttpError(400, "Unknown project");
    data.project = { connect: { id: p.id } };
  }
  if (body.completionDate !== undefined) {
    data.completionDate = body.completionDate ? asDate(body.completionDate) : null;
  } else if (body.status === "ACHIEVED" && !current.completionDate) {
    data.completionDate = asDate(todayISO(user.timezone));
  } else if (body.status && body.status !== "ACHIEVED") {
    data.completionDate = null;
  }
  const m = await prisma.milestone.update({ where: { id: current.id }, data, include: milestoneInclude });
  return json(toMilestoneDTO(m));
});

export const DELETE = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const current = await findOwned(params.id, user.id);
  if (!current) throw notFound("Milestone");
  await prisma.milestone.delete({ where: { id: current.id } });
  return json({ ok: true });
});
