import { prisma } from "@/lib/prisma";
import { json } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return json({ status: "ok", database: "up", time: new Date().toISOString() });
  } catch {
    return json({ status: "error", database: "down", time: new Date().toISOString() }, 503);
  }
}
