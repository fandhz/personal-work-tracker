import { prisma } from "@/lib/prisma";
import { HttpError, json, notFound, readJson, withAuth } from "@/lib/api";
import { dependencyCreateSchema } from "@/lib/validation";
import { ownedTask } from "@/lib/queries";
import { wouldCreateCycle } from "@/lib/task-service";

/** Adds a predecessor to this task (predecessor must finish before this task starts). */
export const POST = withAuth<{ id: string }>(async (req, { user, params }) => {
  const { predecessorId, type } = dependencyCreateSchema.parse(await readJson(req));
  const [task, pred] = await Promise.all([
    prisma.task.findFirst({ where: { id: params.id, ...ownedTask(user.id) }, select: { id: true } }),
    prisma.task.findFirst({ where: { id: predecessorId, ...ownedTask(user.id) }, select: { id: true } }),
  ]);
  if (!task) throw notFound("Task");
  if (!pred) throw notFound("Predecessor task");
  const dep = await prisma.$transaction(async (tx) => {
    if (await wouldCreateCycle(tx, pred.id, task.id)) {
      throw new HttpError(400, "This dependency would create a circular chain");
    }
    return tx.taskDependency.create({ data: { predecessorId: pred.id, successorId: task.id, type } });
  });
  return json(dep, 201);
});
