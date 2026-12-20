import { prisma } from "@/lib/prisma";
import { json, notFound, withAuth } from "@/lib/api";

export const DELETE = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const dep = await prisma.taskDependency.findFirst({
    where: { id: params.id, successor: { project: { ownerId: user.id } } },
    select: { id: true },
  });
  if (!dep) throw notFound("Dependency");
  await prisma.taskDependency.delete({ where: { id: dep.id } });
  return json({ ok: true });
});
