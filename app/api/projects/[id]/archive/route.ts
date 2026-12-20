import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { json, notFound, readJson, withAuth } from "@/lib/api";

const schema = z.object({ archived: z.boolean() });

export const POST = withAuth<{ id: string }>(async (req, { user, params }) => {
  const { archived } = schema.parse(await readJson(req));
  const project = await prisma.project.findFirst({ where: { id: params.id, ownerId: user.id }, select: { id: true } });
  if (!project) throw notFound("Project");
  await prisma.project.update({ where: { id: project.id }, data: { archivedAt: archived ? new Date() : null } });
  return json({ ok: true, archived });
});
