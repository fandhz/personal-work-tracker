import { prisma } from "@/lib/prisma";
import { json, notFound, withAuth } from "@/lib/api";

export const DELETE = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const c = await prisma.comment.findFirst({
    where: { id: params.id, authorId: user.id, task: { project: { ownerId: user.id } } },
    select: { id: true },
  });
  if (!c) throw notFound("Comment");
  await prisma.comment.delete({ where: { id: c.id } });
  return json({ ok: true });
});
