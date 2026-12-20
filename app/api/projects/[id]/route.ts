import { prisma } from "@/lib/prisma";
import { HttpError, json, notFound, readJson, withAuth } from "@/lib/api";
import { projectUpdateSchema } from "@/lib/validation";
import { getProject, projectInclude, toProjectDTO } from "@/lib/queries";
import { toISODate, todayISO } from "@/lib/dates";
import { recalcProject } from "@/lib/progress";
import { deleteUploads } from "@/lib/storage";
import type { Prisma } from "@prisma/client";

const asDate = (s: string) => new Date(`${s}T00:00:00.000Z`);

export const GET = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const project = await getProject(user, params.id);
  if (!project) throw notFound("Project");
  return json(project);
});

export const PATCH = withAuth<{ id: string }>(async (req, { user, params }) => {
  const body = projectUpdateSchema.parse(await readJson(req));
  const current = await prisma.project.findFirst({ where: { id: params.id, ownerId: user.id } });
  if (!current) throw notFound("Project");

  const start = body.startDate ?? toISODate(current.startDate);
  const end = body.endDate ?? toISODate(current.endDate);
  if (end < start) throw new HttpError(400, "End date must be on or after start date");
  if (body.categoryId) {
    const cat = await prisma.category.findFirst({ where: { id: body.categoryId, ownerId: user.id } });
    if (!cat) throw new HttpError(400, "Unknown category");
  }

  const autoProgress = body.autoProgress ?? current.autoProgress;
  const data: Prisma.ProjectUpdateInput = {
    name: body.name,
    code: body.code ? body.code.toUpperCase() : undefined,
    description: body.description,
    startDate: body.startDate ? asDate(body.startDate) : undefined,
    endDate: body.endDate ? asDate(body.endDate) : undefined,
    priority: body.priority,
    status: body.status,
    autoProgress: body.autoProgress,
    expectedOutcome: body.expectedOutcome,
    budget: body.budget,
    notes: body.notes,
    color: body.color,
  };
  if (body.categoryId !== undefined) {
    data.category = body.categoryId ? { connect: { id: body.categoryId } } : { disconnect: true };
  }
  if (!autoProgress && body.progress !== undefined) data.progress = body.progress;
  if (body.status === "COMPLETED" && current.status !== "COMPLETED") {
    data.completedAt = new Date();
    if (!autoProgress) data.progress = 100;
  } else if (body.status && body.status !== "COMPLETED") {
    data.completedAt = null;
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: current.id }, data });
    if (autoProgress && (body.autoProgress === true || body.status !== undefined)) await recalcProject(tx, current.id);
    return tx.project.findUniqueOrThrow({ where: { id: current.id }, include: projectInclude });
  });
  return json(toProjectDTO(updated, todayISO(user.timezone)));
});

export const DELETE = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const project = await prisma.project.findFirst({ where: { id: params.id, ownerId: user.id }, select: { id: true } });
  if (!project) throw notFound("Project");
  const files = await prisma.attachment.findMany({
    where: { OR: [{ projectId: project.id }, { task: { projectId: project.id } }], kind: "FILE" },
    select: { storagePath: true },
  });
  await prisma.project.delete({ where: { id: project.id } });
  await deleteUploads(files.map((f) => f.storagePath));
  return json({ ok: true });
});
