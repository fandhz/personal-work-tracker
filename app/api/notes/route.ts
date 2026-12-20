import { prisma } from "@/lib/prisma";
import { json, readJson, withAuth } from "@/lib/api";
import { noteCreateSchema } from "@/lib/validation";
import { resolveNoteLinks } from "@/lib/task-service";
import { listNotes, noteInclude, toNoteDTO } from "@/lib/queries";
import { NOTE_TYPES, type NoteTypeValue } from "@/lib/constants";
import type { Prisma } from "@prisma/client";

export const GET = withAuth(async (req, { user }) => {
  const sp = new URL(req.url).searchParams;
  const where: Prisma.NoteWhereInput = {};
  if (sp.get("projectId")) where.projectId = sp.get("projectId");
  if (sp.get("taskId")) where.taskId = sp.get("taskId");
  const type = sp.get("type");
  if (type && (NOTE_TYPES as readonly string[]).includes(type)) where.type = type as NoteTypeValue;
  const q = sp.get("q");
  if (q) where.OR = [{ title: { contains: q, mode: "insensitive" } }, { content: { contains: q, mode: "insensitive" } }];
  return json(await listNotes(user, where));
});

export const POST = withAuth(async (req, { user }) => {
  const body = noteCreateSchema.parse(await readJson(req));
  const links = await resolveNoteLinks(user.id, body.projectId, body.taskId);
  const n = await prisma.note.create({
    data: { ownerId: user.id, title: body.title, content: body.content, type: body.type, pinned: body.pinned, ...links },
    include: noteInclude,
  });
  return json(toNoteDTO(n), 201);
});
