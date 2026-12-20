import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { HttpError, json, readJson, withAuth } from "@/lib/api";
import { settingsSchema } from "@/lib/validation";
import { logger } from "@/lib/logger";
import { reauthLimiter } from "@/lib/rate-limit";

export const GET = withAuth(async (_req, { user }) => {
  const { sessionVersion: _sv, ...publicUser } = user;
  return json(publicUser);
});

export const PATCH = withAuth(async (req, { user }) => {
  const { currentPassword, ...body } = settingsSchema.parse(await readJson(req));
  const email = body.email?.toLowerCase();
  const emailChanged = email !== undefined && email !== user.email;

  // The login email receives sign-in codes, so changing it requires the current password.
  if (emailChanged) {
    const key = `user:${user.id}`;
    if (reauthLimiter.blocked(key)) throw new HttpError(429, "Too many attempts. Try again in 15 minutes.");
    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
    if (!currentPassword || !(await bcrypt.compare(currentPassword, row.passwordHash))) {
      reauthLimiter.fail(key);
      throw new HttpError(400, "Enter your current password to change the login email");
    }
    reauthLimiter.reset(key);
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { ...body, email },
    select: {
      id: true, name: true, email: true, timezone: true, timelineYear: true,
      weekStartsOn: true, weeklyCapacityHours: true, maxActiveTasks: true,
    },
  });
  if (emailChanged) logger.info("Login email changed", { from: user.email, to: updated.email });
  return json(updated);
});
