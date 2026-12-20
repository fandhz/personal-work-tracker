import { prisma } from "@/lib/prisma";
import { json, notFound, readJson, withAuth } from "@/lib/api";
import { recurrenceSchema } from "@/lib/validation";
import { ownedTask } from "@/lib/queries";

const asDate = (s: string) => new Date(`${s}T00:00:00.000Z`);

/** Set (or clear with null) the recurrence rule of a task. */
export const PUT = withAuth<{ id: string }>(async (req, { user, params }) => {
  const rule = recurrenceSchema.parse(await readJson(req));
  const task = await prisma.task.findFirst({ where: { id: params.id, ...ownedTask(user.id) }, select: { id: true, startDate: true } });
  if (!task) throw notFound("Task");
  if (rule === null) {
    await prisma.recurrenceRule.deleteMany({ where: { taskId: task.id } });
    return json({ recurrence: null });
  }
  const data = {
    frequency: rule.frequency,
    interval: rule.interval,
    daysOfWeek: rule.frequency === "WEEKLY" ? rule.daysOfWeek : [],
    endDate: rule.endDate ? asDate(rule.endDate) : null,
    count: rule.count ?? null,
    // Anchor monthly/yearly series to the current occurrence's day of month.
    anchorDay: task.startDate.getUTCDate(),
  };
  const saved = await prisma.recurrenceRule.upsert({
    where: { taskId: task.id },
    update: data,
    create: { taskId: task.id, ...data },
  });
  return json({ recurrence: saved });
});
