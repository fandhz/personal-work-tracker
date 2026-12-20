import { prisma } from "@/lib/prisma";
import { json, notFound, readJson, withAuth } from "@/lib/api";
import { categorySchema } from "@/lib/validation";

export const PATCH = withAuth<{ id: string }>(async (req, { user, params }) => {
  const body = categorySchema.partial().parse(await readJson(req));
  const c = await prisma.category.findFirst({ where: { id: params.id, ownerId: user.id } });
  if (!c) throw notFound("Category");
  return json(await prisma.category.update({ where: { id: c.id }, data: body }));
});

/** Deleting a category keeps its projects (they become uncategorised). */
export const DELETE = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const c = await prisma.category.findFirst({ where: { id: params.id, ownerId: user.id } });
  if (!c) throw notFound("Category");
  await prisma.category.delete({ where: { id: c.id } });
  return json({ ok: true });
});
