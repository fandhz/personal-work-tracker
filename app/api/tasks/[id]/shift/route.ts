import { prisma } from "@/lib/prisma";
import { json, notFound, readJson, withAuth } from "@/lib/api";
import { shiftSchema } from "@/lib/validation";
import { ownedTask } from "@/lib/queries";
import { shiftTaskTree } from "@/lib/task-service";

/** Moves a task (and its subtasks) by N days, keeping durations. */
export const POST = withAuth<{ id: string }>(async (req, { user, params }) => {
  const { days } = shiftSchema.parse(await readJson(req));
  const task = await prisma.task.findFirst({ where: { id: params.id, ...ownedTask(user.id) }, select: { id: true } });
  if (!task) throw notFound("Task");
  await prisma.$transaction((tx) => shiftTaskTree(tx, task.id, days));
  return json({ ok: true, days });
});
