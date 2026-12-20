import { prisma } from "@/lib/prisma";
import { json, notFound, readJson, withAuth } from "@/lib/api";
import { commentCreateSchema } from "@/lib/validation";
import { ownedTask } from "@/lib/queries";

export const POST = withAuth<{ id: string }>(async (req, { user, params }) => {
  const { body } = commentCreateSchema.parse(await readJson(req));
  const task = await prisma.task.findFirst({ where: { id: params.id, ...ownedTask(user.id) }, select: { id: true } });
  if (!task) throw notFound("Task");
  const c = await prisma.comment.create({ data: { taskId: task.id, authorId: user.id, body } });
  await prisma.task.update({ where: { id: task.id }, data: { updatedAt: new Date() } });
  return json({ id: c.id, body: c.body, authorName: user.name, createdAt: c.createdAt.toISOString() }, 201);
});
