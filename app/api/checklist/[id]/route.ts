import { prisma } from "@/lib/prisma";
import { json, notFound, readJson, withAuth } from "@/lib/api";
import { checklistUpdateSchema } from "@/lib/validation";
import { recalcTaskTree } from "@/lib/progress";

async function findOwned(id: string, userId: string) {
  return prisma.checklistItem.findFirst({ where: { id, task: { project: { ownerId: userId } } } });
}

export const PATCH = withAuth<{ id: string }>(async (req, { user, params }) => {
  const body = checklistUpdateSchema.parse(await readJson(req));
  const item = await findOwned(params.id, user.id);
  if (!item) throw notFound("Checklist item");
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.checklistItem.update({ where: { id: item.id }, data: body });
    await recalcTaskTree(tx, item.taskId);
    return u;
  });
  return json(updated);
});

export const DELETE = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const item = await findOwned(params.id, user.id);
  if (!item) throw notFound("Checklist item");
  await prisma.$transaction(async (tx) => {
    await tx.checklistItem.delete({ where: { id: item.id } });
    await recalcTaskTree(tx, item.taskId);
  });
  return json({ ok: true });
});
