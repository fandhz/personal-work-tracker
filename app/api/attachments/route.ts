import { prisma } from "@/lib/prisma";
import { HttpError, json, readJson, withAuth } from "@/lib/api";
import { linkAttachmentSchema } from "@/lib/validation";
import { toAttachmentDTO } from "@/lib/queries";
import { maxUploadBytes, saveUpload } from "@/lib/storage";
import { safeFileName } from "@/lib/utils";

async function resolveTarget(userId: string, projectId?: string | null, taskId?: string | null) {
  if (taskId) {
    const t = await prisma.task.findFirst({ where: { id: taskId, project: { ownerId: userId } }, select: { id: true } });
    if (!t) throw new HttpError(400, "Unknown task");
    return { taskId: t.id, projectId: null };
  }
  if (projectId) {
    const p = await prisma.project.findFirst({ where: { id: projectId, ownerId: userId }, select: { id: true } });
    if (!p) throw new HttpError(400, "Unknown project");
    return { projectId: p.id, taskId: null };
  }
  throw new HttpError(400, "projectId or taskId is required");
}

/** Upload a file (multipart/form-data: file, projectId|taskId) or add a link (JSON). */
export const POST = withAuth(async (req, { user }) => {
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    // Refuse oversized bodies before buffering them (multipart overhead allowance: 1 MB).
    const declared = Number(req.headers.get("content-length") ?? 0);
    if (declared > maxUploadBytes() + 1024 * 1024) {
      throw new HttpError(413, `File is too large (max ${Math.round(maxUploadBytes() / 1024 / 1024)} MB)`);
    }
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new HttpError(400, "No file uploaded");
    if (file.size === 0) throw new HttpError(400, "File is empty");
    if (file.size > maxUploadBytes()) {
      throw new HttpError(413, `File is too large (max ${Math.round(maxUploadBytes() / 1024 / 1024)} MB)`);
    }
    const target = await resolveTarget(user.id, form.get("projectId") as string | null, form.get("taskId") as string | null);
    const storagePath = await saveUpload(await file.arrayBuffer(), file.name);
    const a = await prisma.attachment.create({
      data: {
        ...target,
        kind: "FILE",
        name: safeFileName(file.name),
        storagePath,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
      },
    });
    return json(toAttachmentDTO(a), 201);
  }
  const body = linkAttachmentSchema.parse(await readJson(req));
  const target = await resolveTarget(user.id, body.projectId, body.taskId);
  const a = await prisma.attachment.create({ data: { ...target, kind: "LINK", name: body.name, url: body.url } });
  return json(toAttachmentDTO(a), 201);
});
