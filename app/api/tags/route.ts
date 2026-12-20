import { prisma } from "@/lib/prisma";
import { json, readJson, withAuth } from "@/lib/api";
import { tagSchema } from "@/lib/validation";
import { listTags } from "@/lib/queries";

export const GET = withAuth(async (_req, { user }) => json(await listTags(user.id)));

export const POST = withAuth(async (req, { user }) => {
  const body = tagSchema.parse(await readJson(req));
  const t = await prisma.tag.create({
    data: { ownerId: user.id, name: body.name.toLowerCase(), color: body.color ?? "#64748b" },
  });
  return json(t, 201);
});
