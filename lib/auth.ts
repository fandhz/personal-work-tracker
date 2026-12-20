/**
 * Edge-safe session token helpers (used by middleware and route handlers).
 * Sessions are stateless HS256 JWTs stored in an HttpOnly cookie.
 */
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "pwt_session";

export interface SessionPayload {
  sub: string; // user id
  email: string;
  /** Must equal User.sessionVersion; bumping it revokes every issued session. */
  sv: number;
}

/** Token type claim: only tokens minted by signSession are accepted as sessions. */
const SESSION_TYP = "session";

function secretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_SECRET is missing or too short (min 16 chars, 32+ recommended).");
  }
  return new TextEncoder().encode(secret);
}

export function sessionMaxAgeSeconds() {
  const days = Number(process.env.SESSION_DAYS ?? 14);
  return Math.max(1, Number.isFinite(days) ? days : 14) * 24 * 60 * 60;
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ email: payload.email, sv: payload.sv, typ: SESSION_TYP })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${sessionMaxAgeSeconds()}s`)
    .sign(secretKey());
}

export async function verifySession(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (!payload.sub || payload.typ !== SESSION_TYP) return null;
    return { sub: payload.sub, email: String(payload.email ?? ""), sv: Number(payload.sv ?? -1) };
  } catch {
    return null;
  }
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    // Secure by default; set SECURE_COOKIES=false only for plain-HTTP local use.
    secure: process.env.SECURE_COOKIES !== "false",
    path: "/",
    maxAge: sessionMaxAgeSeconds(),
  };
}
