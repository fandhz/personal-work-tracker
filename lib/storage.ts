/**
 * Attachment file storage on a local directory (a Docker volume in production).
 */
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { logger } from "./logger";

export function uploadDir() {
  return path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), "data", "uploads"));
}

export function maxUploadBytes() {
  const mb = Number(process.env.MAX_UPLOAD_MB ?? 20);
  return (Number.isFinite(mb) && mb > 0 ? mb : 20) * 1024 * 1024;
}

export async function saveUpload(data: ArrayBuffer, originalName: string): Promise<string> {
  const dir = uploadDir();
  await mkdir(dir, { recursive: true });
  const ext = path.extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, "").slice(0, 10);
  const name = `${randomUUID()}${ext}`;
  await writeFile(path.join(dir, name), Buffer.from(data));
  return name;
}

function resolveSafe(storagePath: string) {
  const dir = uploadDir();
  const full = path.resolve(dir, path.basename(storagePath));
  if (!full.startsWith(dir)) throw new Error("Invalid storage path");
  return full;
}

export async function readUpload(storagePath: string) {
  return readFile(resolveSafe(storagePath));
}

export async function deleteUploads(paths: (string | null | undefined)[]) {
  for (const p of paths) {
    if (!p) continue;
    try {
      await unlink(resolveSafe(p));
    } catch (e) {
      logger.warn("Could not delete upload", { path: p, error: e instanceof Error ? e.message : String(e) });
    }
  }
}

/** MIME types that are safe to show inline in the browser. Everything else downloads. */
export const INLINE_MIME = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf", "text/plain"]);
