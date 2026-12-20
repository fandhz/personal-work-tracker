import { prisma } from "@/lib/prisma";
import { HttpError, json, readJson, withAuth } from "@/lib/api";
import { projectCreateSchema } from "@/lib/validation";
import { listProjects, projectInclude, toProjectDTO } from "@/lib/queries";
import { autoCode, uniqueProjectCode } from "@/lib/task-service";
import { todayISO } from "@/lib/dates";

const asDate = (s: string) => new Date(`${s}T00:00:00.000Z`);

export const GET = withAuth(async (req, { user }) => {
  const url = new URL(req.url);
  const projects = await listProjects(user, { includeArchived: url.searchParams.get("archived") === "true" });
  return json(projects);
});

export const POST = withAuth(async (req, { user }) => {
  const body = projectCreateSchema.parse(await readJson(req));
  if (body.categoryId) {
    const cat = await prisma.category.findFirst({ where: { id: body.categoryId, ownerId: user.id } });
    if (!cat) throw new HttpError(400, "Unknown category");
  }
  const project = await prisma.$transaction(async (tx) => {
    let code: string;
    if (body.code) {
      code = body.code.toUpperCase();
      const exists = await tx.project.findUnique({ where: { ownerId_code: { ownerId: user.id, code } } });
      if (exists) throw new HttpError(409, `Project code ${code} is already used`);
    } else {
      code = await uniqueProjectCode(tx, user.id, autoCode(body.name));
    }
    const count = await tx.project.count({ where: { ownerId: user.id } });
    return tx.project.create({
      data: {
        ownerId: user.id,
        code,
        name: body.name,
        description: body.description ?? null,
        categoryId: body.categoryId ?? null,
        startDate: asDate(body.startDate),
        endDate: asDate(body.endDate),
        priority: body.priority,
        status: body.status,
        progress: body.status === "COMPLETED" ? 100 : body.progress,
        autoProgress: body.autoProgress,
        expectedOutcome: body.expectedOutcome ?? null,
        budget: body.budget ?? null,
        notes: body.notes ?? null,
        color: body.color ?? null,
        completedAt: body.status === "COMPLETED" ? new Date() : null,
        sortOrder: count,
      },
      include: projectInclude,
    });
  });
  return json(toProjectDTO(project, todayISO(user.timezone)), 201);
});
