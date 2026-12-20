import { prisma } from "@/lib/prisma";
import { json, notFound, withAuth } from "@/lib/api";
import { copyDependencies, duplicateTaskTree, uniqueProjectCode } from "@/lib/task-service";
import { recalcProject } from "@/lib/progress";

export const POST = withAuth<{ id: string }>(async (_req, { user, params }) => {
  const src = await prisma.project.findFirst({
    where: { id: params.id, ownerId: user.id },
    include: {
      tasks: { where: { parentId: null }, select: { id: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      milestones: true,
    },
  });
  if (!src) throw notFound("Project");

  const created = await prisma.$transaction(
    async (tx) => {
      const code = await uniqueProjectCode(tx, user.id, src.code.replace(/^SAMPLE-/, ""));
      const count = await tx.project.count({ where: { ownerId: user.id } });
      const copy = await tx.project.create({
        data: {
          ownerId: user.id,
          code,
          name: `${src.name} (Copy)`,
          description: src.description,
          categoryId: src.categoryId,
          startDate: src.startDate,
          endDate: src.endDate,
          priority: src.priority,
          status: "NOT_STARTED",
          progress: 0,
          autoProgress: src.autoProgress,
          expectedOutcome: src.expectedOutcome,
          budget: src.budget,
          notes: src.notes,
          color: src.color,
          sortOrder: count,
        },
      });
      const idMap = new Map<string, string>();
      for (const t of src.tasks) await duplicateTaskTree(tx, t.id, { projectId: copy.id, parentId: null }, idMap);
      await copyDependencies(tx, idMap);
      for (const m of src.milestones) {
        await tx.milestone.create({
          data: { projectId: copy.id, name: m.name, description: m.description, targetDate: m.targetDate, notes: m.notes },
        });
      }
      await recalcProject(tx, copy.id);
      return copy;
    },
    { timeout: 30_000 },
  );
  return json({ id: created.id, code: created.code }, 201);
});
