import { prisma } from "@/lib/prisma";
import { json, withAuth } from "@/lib/api";
import { countSampleData, loadSampleData, removeSampleData } from "@/lib/sample-data";
import { logger } from "@/lib/logger";

export const GET = withAuth(async (_req, { user }) => json(await countSampleData(prisma, user.id)));

export const POST = withAuth(async (_req, { user }) => {
  const res = await loadSampleData(prisma, user.id);
  logger.info("Sample data loaded", { projects: res.projectsCreated });
  return json(res, 201);
});

export const DELETE = withAuth(async (_req, { user }) => {
  const res = await removeSampleData(prisma, user.id);
  logger.info("Sample data removed", res);
  return json(res);
});
