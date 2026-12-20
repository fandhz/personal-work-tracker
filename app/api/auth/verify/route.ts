import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/auth";
import { handleError, json, readJson } from "@/lib/api";
import { logger } from "@/lib/logger";
import { clientIp } from "@/lib/client-ip";
import { codeLimiter } from "@/lib/rate-limit";
import { CHALLENGE_COOKIE, LoginCodeError, challengeCookieOptions, verifyChallenge } from "@/lib/login-code";

const schema = z.object({ code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code") });

/** Step 2: the emailed code. Issues the session on success. */
export async function POST(req: Request) {
  const ip = clientIp(req);
  try {
    if (codeLimiter.blocked(`ip:${ip}`)) {
      return json({ error: "Too many incorrect codes. Try again in 15 minutes." }, 429);
    }
    const { code } = schema.parse(await readJson(req));
    const challengeId = (await cookies()).get(CHALLENGE_COOKIE)?.value;
    const user = await verifyChallenge(challengeId, code);

    const token = await signSession({ sub: user.id, email: user.email, sv: user.sessionVersion });
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    res.cookies.set(CHALLENGE_COOKIE, "", challengeCookieOptions(0));
    logger.info("Login", { email: user.email, ip, method: "email-code" });
    return res;
  } catch (e) {
    if (e instanceof LoginCodeError) {
      if (e.status === 401 || e.status === 429) codeLimiter.fail(`ip:${ip}`);
      logger.warn("Sign-in code rejected", { ip, reason: e.message });
      return json({ error: e.message }, e.status);
    }
    return handleError(e, req);
  }
}
