/**
 * Email verification code ("second factor") for sign-in.
 *
 * Flow: correct password → createChallenge() emails a 6-digit code and returns a random challenge id
 * (kept in an HttpOnly cookie) → verifyChallenge() checks the code → session is issued.
 * Only an HMAC of the code is stored; codes expire, are single-use and allow a few attempts.
 */
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { prisma } from "./prisma";
import { escapeHtml, sendMail, smtpConfigured } from "./mailer";
import { logger } from "./logger";

export const CHALLENGE_COOKIE = "pwt_challenge";
export const MAX_CODE_ATTEMPTS = 5;
export const MAX_SENDS_PER_CHALLENGE = 5;
export const RESEND_COOLDOWN_SECONDS = 60;
/** Max sign-in challenges (each sends an email) per account in the rolling window. */
const MAX_CHALLENGES_PER_WINDOW = 5;
const CHALLENGE_WINDOW_MS = 15 * 60 * 1000;

export class LoginCodeError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Email codes are on unless LOGIN_EMAIL_CODE=false. */
export function emailCodeEnabled(): boolean {
  return process.env.LOGIN_EMAIL_CODE !== "false";
}

export function codeTtlMinutes(): number {
  const n = Number(process.env.LOGIN_CODE_TTL_MINUTES ?? 10);
  return Number.isFinite(n) && n >= 1 && n <= 60 ? Math.floor(n) : 10;
}

export function challengeCookieOptions(maxAgeSeconds = codeTtlMinutes() * 60) {
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: process.env.SECURE_COOKIES !== "false",
    path: "/api/auth",
    maxAge: maxAgeSeconds,
  };
}

function hashCode(challengeId: string, code: string): string {
  return createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`${challengeId}:${code}`).digest("hex");
}

function newCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${"•".repeat(Math.max(1, local.length - visible.length))}@${domain}`;
}

async function deliverCode(to: string, name: string, code: string, ip: string) {
  const minutes = codeTtlMinutes();
  const when = new Date().toUTCString();
  if (!smtpConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      // Development convenience only — never in production.
      logger.warn("SMTP not configured; development sign-in code", { to, code });
      return;
    }
    throw new LoginCodeError(503, "Email verification is enabled but SMTP is not configured on the server.");
  }
  await sendMail({
    to,
    subject: `${code} is your Work Timeline sign-in code`,
    text:
      `Hi ${name},\n\nYour sign-in code is: ${code}\n\nIt expires in ${minutes} minutes and can be used once.\n` +
      `Requested at ${when} from IP ${ip}.\n\nIf this wasn't you, someone knows your password — change it in Settings → Security.\n`,
    html:
      `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:480px;margin:auto;padding:24px;color:#111">` +
      `<p>Hi ${escapeHtml(name)},</p><p>Your sign-in code is:</p>` +
      `<p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:16px 0;font-family:ui-monospace,Menlo,Consolas,monospace">${code}</p>` +
      `<p>It expires in ${minutes} minutes and can be used once.</p>` +
      `<p style="color:#666;font-size:13px">Requested at ${escapeHtml(when)} from IP ${escapeHtml(ip)}.<br>` +
      `If this wasn't you, someone knows your password — change it in Settings → Security.</p></div>`,
  });
}

/** Creates a challenge for a user whose password was just verified, and emails the code. */
export async function createChallenge(user: { id: string; email: string; name: string }, ip: string): Promise<string> {
  const now = new Date();
  // Housekeeping: drop this user's expired/consumed challenges.
  await prisma.loginChallenge.deleteMany({
    where: { userId: user.id, OR: [{ expiresAt: { lt: now } }, { consumedAt: { not: null } }] },
  });
  const recent = await prisma.loginChallenge.count({
    where: { userId: user.id, createdAt: { gt: new Date(now.getTime() - CHALLENGE_WINDOW_MS) } },
  });
  if (recent >= MAX_CHALLENGES_PER_WINDOW) {
    throw new LoginCodeError(429, "Too many sign-in codes requested. Try again in 15 minutes.");
  }
  // Only the newest code is valid.
  await prisma.loginChallenge.deleteMany({ where: { userId: user.id } });

  const id = randomBytes(32).toString("base64url");
  const code = newCode();
  await prisma.loginChallenge.create({
    data: {
      id,
      userId: user.id,
      codeHash: hashCode(id, code),
      expiresAt: new Date(now.getTime() + codeTtlMinutes() * 60_000),
      ip,
    },
  });
  try {
    await deliverCode(user.email, user.name, code, ip);
  } catch (e) {
    await prisma.loginChallenge.deleteMany({ where: { id } });
    if (e instanceof LoginCodeError) throw e;
    logger.error("Sending sign-in code failed", { to: user.email, error: e instanceof Error ? e.message : String(e) });
    throw new LoginCodeError(502, "Could not send the verification email. Try again later.");
  }
  return id;
}

async function activeChallenge(challengeId: string | undefined) {
  if (!challengeId) throw new LoginCodeError(401, "Your sign-in session expired. Sign in again.");
  const ch = await prisma.loginChallenge.findUnique({
    where: { id: challengeId },
    include: { user: { select: { id: true, email: true, name: true, sessionVersion: true } } },
  });
  if (!ch || ch.consumedAt || ch.expiresAt < new Date()) {
    throw new LoginCodeError(401, "Your code expired. Sign in again.");
  }
  return ch;
}

/** Checks a code. Returns the user on success; throws LoginCodeError otherwise. */
export async function verifyChallenge(challengeId: string | undefined, code: string) {
  const ch = await activeChallenge(challengeId);
  if (ch.attempts >= MAX_CODE_ATTEMPTS) {
    await prisma.loginChallenge.deleteMany({ where: { id: ch.id } });
    throw new LoginCodeError(429, "Too many incorrect codes. Sign in again.");
  }
  const expected = Buffer.from(ch.codeHash, "hex");
  const actual = Buffer.from(hashCode(ch.id, code), "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    const updated = await prisma.loginChallenge.update({ where: { id: ch.id }, data: { attempts: { increment: 1 } } });
    const left = MAX_CODE_ATTEMPTS - updated.attempts;
    if (left <= 0) {
      await prisma.loginChallenge.deleteMany({ where: { id: ch.id } });
      throw new LoginCodeError(429, "Too many incorrect codes. Sign in again.");
    }
    throw new LoginCodeError(401, `Incorrect code. ${left} attempt${left === 1 ? "" : "s"} left.`);
  }
  // Single use: only one concurrent request can consume the challenge.
  const consumed = await prisma.loginChallenge.updateMany({
    where: { id: ch.id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  if (consumed.count !== 1) throw new LoginCodeError(401, "This code was already used. Sign in again.");
  return ch.user;
}

/** Sends a fresh code for an existing challenge (rate limited). */
export async function resendChallenge(challengeId: string | undefined, ip: string) {
  const ch = await activeChallenge(challengeId);
  const waited = (Date.now() - ch.lastSentAt.getTime()) / 1000;
  if (waited < RESEND_COOLDOWN_SECONDS) {
    throw new LoginCodeError(429, `Please wait ${Math.ceil(RESEND_COOLDOWN_SECONDS - waited)} seconds before requesting another code.`);
  }
  if (ch.sendCount >= MAX_SENDS_PER_CHALLENGE) {
    throw new LoginCodeError(429, "Too many codes sent. Sign in again.");
  }
  const code = newCode();
  await prisma.loginChallenge.update({
    where: { id: ch.id },
    data: {
      codeHash: hashCode(ch.id, code),
      sendCount: { increment: 1 },
      lastSentAt: new Date(),
      expiresAt: new Date(Date.now() + codeTtlMinutes() * 60_000),
    },
  });
  try {
    await deliverCode(ch.user.email, ch.user.name, code, ip);
  } catch (e) {
    if (e instanceof LoginCodeError) throw e;
    logger.error("Resending sign-in code failed", { to: ch.user.email, error: e instanceof Error ? e.message : String(e) });
    throw new LoginCodeError(502, "Could not send the verification email. Try again later.");
  }
}
