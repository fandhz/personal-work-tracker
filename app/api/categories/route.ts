import { prisma } from "@/lib/prisma";
import { json, readJson, withAuth } from "@/lib/api";
import { categorySchema } from "@/lib/validation";
import { listCategories } from "@/lib/queries";

export const GET = withAuth(async (_req, { user }) => json(await listCategories(user.id)));

export const POST = withAuth(async (req, { user }) => {
  const body = categorySchema.parse(await readJson(req));
  const count = await prisma.category.count({ where: { ownerId: user.id } });
  const c = await prisma.category.create({
    data: { ownerId: user.id, name: body.name, color: body.color, sortOrder: body.sortOrder ?? count },
  });
  return json(c, 201);
});
