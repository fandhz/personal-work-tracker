import { prisma } from "@/lib/prisma";
import { json, notFound, readJson, withAuth } from "@/lib/api";
import { noteUpdateSchema } from "@/lib/validation";
import { noteInclude, toNoteDTO } from "@/lib/queries";
import { resolveNoteLinks } from "@/lib/task-service";
import type { Prisma } from "@prisma/client";

export const GET = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const n = await prisma.note.findFirst({ where: { id: params.id, ownerId: user.id }, include: noteInclude });
  if (!n) throw notFound("Note");
  return json(toNoteDTO(n));
});

export const PATCH = withAuth<{ id: string }>(async (req, { user, params }) => {
  const body = noteUpdateSchema.parse(await readJson(req));
  const current = await prisma.note.findFirst({ where: { id: params.id, ownerId: user.id } });
  if (!current) throw notFound("Note");
  const data: Prisma.NoteUncheckedUpdateInput = {
    title: body.title,
    content: body.content,
    type: body.type,
    pinned: body.pinned,
  };
  if (body.projectId !== undefined || body.taskId !== undefined) {
    const links = await resolveNoteLinks(
      user.id,
      body.projectId !== undefined ? body.projectId : current.projectId,
      body.taskId !== undefined ? body.taskId : current.taskId,
    );
    data.projectId = links.projectId;
    data.taskId = links.taskId;
  }
  const n = await prisma.note.update({ where: { id: current.id }, data, include: noteInclude });
  return json(toNoteDTO(n));
});

export const DELETE = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const current = await prisma.note.findFirst({ where: { id: params.id, ownerId: user.id }, select: { id: true } });
  if (!current) throw notFound("Note");
  await prisma.note.delete({ where: { id: current.id } });
  return json({ ok: true });
});
