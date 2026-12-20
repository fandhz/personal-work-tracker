import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { HttpError, readJson, withAuth } from "@/lib/api";
import { passwordChangeSchema } from "@/lib/validation";
import { logger } from "@/lib/logger";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/auth";
import { reauthLimiter } from "@/lib/rate-limit";

/** Changes the password and revokes every other session (this one gets a fresh cookie). */
export const POST = withAuth(async (req, { user }) => {
  const key = `user:${user.id}`;
  if (reauthLimiter.blocked(key)) throw new HttpError(429, "Too many attempts. Try again in 15 minutes.");
  const { currentPassword, newPassword } = passwordChangeSchema.parse(await readJson(req));
  const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  if (!(await bcrypt.compare(currentPassword, row.passwordHash))) {
    reauthLimiter.fail(key);
    throw new HttpError(400, "Current password is incorrect");
  }
  reauthLimiter.reset(key);
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(newPassword, 12), sessionVersion: { increment: 1 } },
    select: { id: true, email: true, sessionVersion: true },
  });
  logger.info("Password changed; other sessions revoked", { email: user.email });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await signSession({ sub: updated.id, email: updated.email, sv: updated.sessionVersion }), sessionCookieOptions());
  return res;
});
