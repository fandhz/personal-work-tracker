import { prisma } from "@/lib/prisma";
import { json, notFound, readJson, withAuth } from "@/lib/api";
import { checklistCreateSchema } from "@/lib/validation";
import { ownedTask } from "@/lib/queries";
import { recalcTaskTree } from "@/lib/progress";

export const POST = withAuth<{ id: string }>(async (req, { user, params }) => {
  const { text } = checklistCreateSchema.parse(await readJson(req));
  const task = await prisma.task.findFirst({ where: { id: params.id, ...ownedTask(user.id) }, select: { id: true } });
  if (!task) throw notFound("Task");
  const item = await prisma.$transaction(async (tx) => {
    const max = await tx.checklistItem.aggregate({ where: { taskId: task.id }, _max: { sortOrder: true } });
    const created = await tx.checklistItem.create({
      data: { taskId: task.id, text, sortOrder: (max._max.sortOrder ?? -1) + 1 },
    });
    await recalcTaskTree(tx, task.id);
    return created;
  });
  return json(item, 201);
});
