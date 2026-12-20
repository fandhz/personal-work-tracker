import { prisma } from "@/lib/prisma";
import { json, notFound, readJson, withAuth } from "@/lib/api";
import { tagSchema } from "@/lib/validation";

export const PATCH = withAuth<{ id: string }>(async (req, { user, params }) => {
  const body = tagSchema.partial().parse(await readJson(req));
  const t = await prisma.tag.findFirst({ where: { id: params.id, ownerId: user.id } });
  if (!t) throw notFound("Tag");
  return json(
    await prisma.tag.update({
      where: { id: t.id },
      data: { name: body.name?.toLowerCase(), color: body.color },
    }),
  );
});

export const DELETE = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const t = await prisma.tag.findFirst({ where: { id: params.id, ownerId: user.id } });
  if (!t) throw notFound("Tag");
  await prisma.tag.delete({ where: { id: t.id } });
  return json({ ok: true });
});
