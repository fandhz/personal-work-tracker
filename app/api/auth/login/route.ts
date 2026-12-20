import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/auth";
import { handleError, json, readJson } from "@/lib/api";
import { loginSchema } from "@/lib/validation";
import { logger } from "@/lib/logger";
import { clientIp } from "@/lib/client-ip";
import { loginLimiter } from "@/lib/rate-limit";
import {
  CHALLENGE_COOKIE,
  LoginCodeError,
  challengeCookieOptions,
  createChallenge,
  emailCodeEnabled,
  maskEmail,
} from "@/lib/login-code";

let dummyHash: string | null = null;
const TOO_MANY = "Too many sign-in attempts. Try again in 15 minutes.";

/** Step 1: email + password. Issues a session directly, or emails a verification code. */
export async function POST(req: Request) {
  try {
    const ip = clientIp(req);
    if (loginLimiter.blocked(`ip:${ip}`)) return json({ error: TOO_MANY }, 429);

    const { email: rawEmail, password } = loginSchema.parse(await readJson(req));
    const email = rawEmail.toLowerCase();
    const acct = `acct:${email}`;
    if (loginLimiter.blocked(acct)) return json({ error: TOO_MANY }, 429);

    const user = await prisma.user.findUnique({ where: { email } });
    let ok = false;
    if (user) ok = await bcrypt.compare(password, user.passwordHash);
    else {
      dummyHash ??= await bcrypt.hash("timing-equaliser", 12);
      await bcrypt.compare(password, dummyHash);
    }

    if (!user || !ok) {
      loginLimiter.fail(`ip:${ip}`, acct);
      logger.warn("Failed login", { email, ip });
      return json({ error: "Invalid email or password" }, 401);
    }
    loginLimiter.reset(`ip:${ip}`, acct);

    if (emailCodeEnabled()) {
      const challengeId = await createChallenge(user, ip);
      logger.info("Sign-in code sent", { email: user.email, ip });
      const res = NextResponse.json({ verify: true, email: maskEmail(user.email) });
      res.cookies.set(CHALLENGE_COOKIE, challengeId, challengeCookieOptions());
      return res;
    }

    const token = await signSession({ sub: user.id, email: user.email, sv: user.sessionVersion });
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    logger.info("Login", { email: user.email, ip });
    return res;
  } catch (e) {
    if (e instanceof LoginCodeError) return json({ error: e.message }, e.status);
    return handleError(e, req);
  }
}
