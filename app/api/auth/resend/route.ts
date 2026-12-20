import { cookies } from "next/headers";
import { handleError, json } from "@/lib/api";
import { clientIp } from "@/lib/client-ip";
import { CHALLENGE_COOKIE, LoginCodeError, resendChallenge } from "@/lib/login-code";

/** Sends a fresh code for the pending sign-in (60 s cooldown, max 5 per sign-in). */
export async function POST(req: Request) {
  try {
    const challengeId = (await cookies()).get(CHALLENGE_COOKIE)?.value;
    await resendChallenge(challengeId, clientIp(req));
    return json({ ok: true });
  } catch (e) {
    if (e instanceof LoginCodeError) return json({ error: e.message }, e.status);
    return handleError(e, req);
  }
}
