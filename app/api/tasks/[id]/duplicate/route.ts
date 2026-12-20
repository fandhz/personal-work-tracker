import { prisma } from "@/lib/prisma";
import { json, notFound, withAuth } from "@/lib/api";
import { ownedTask } from "@/lib/queries";
import { copyDependencies, duplicateTaskTree } from "@/lib/task-service";
import { recalcProject, recalcTaskTree } from "@/lib/progress";

export const POST = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const task = await prisma.task.findFirst({
    where: { id: params.id, ...ownedTask(user.id) },
    select: { id: true, parentId: true, projectId: true },
  });
  if (!task) throw notFound("Task");
  const newId = await prisma.$transaction(
    async (tx) => {
      const map = await duplicateTaskTree(tx, task.id, { rename: true });
      await copyDependencies(tx, map);
      const id = map.get(task.id)!;
      await recalcTaskTree(tx, id);
      if (!task.parentId) await recalcProject(tx, task.projectId);
      return id;
    },
    { timeout: 20_000 },
  );
  return json({ id: newId }, 201);
});
