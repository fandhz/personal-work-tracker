import { prisma } from "@/lib/prisma";
import { HttpError, json, notFound, withAuth } from "@/lib/api";
import { INLINE_MIME, deleteUploads, readUpload } from "@/lib/storage";

async function findOwned(id: string, userId: string) {
  return prisma.attachment.findFirst({
    where: {
      id,
      OR: [{ project: { ownerId: userId } }, { task: { project: { ownerId: userId } } }],
    },
  });
}

export const GET = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const a = await findOwned(params.id, user.id);
  if (!a) throw notFound("Attachment");
  if (a.kind === "LINK" || !a.storagePath) throw new HttpError(400, "Attachment is a link");
  let data: Buffer;
  try {
    data = await readUpload(a.storagePath);
  } catch {
    throw notFound("Attachment file");
  }
  const mime = a.mimeType ?? "application/octet-stream";
  const inline = INLINE_MIME.has(mime);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": inline ? mime : "application/octet-stream",
      "Content-Length": String(data.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(a.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
      "Cache-Control": "private, max-age=0",
    },
  });
});

export const DELETE = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const a = await findOwned(params.id, user.id);
  if (!a) throw notFound("Attachment");
  await prisma.attachment.delete({ where: { id: a.id } });
  if (a.storagePath) await deleteUploads([a.storagePath]);
  return json({ ok: true });
});
