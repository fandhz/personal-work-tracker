/**
 * Outgoing email over SMTP (nodemailer). Configured entirely from environment variables:
 *   SMTP_HOST, SMTP_PORT (587), SMTP_SECURE (true for port 465), SMTP_USER, SMTP_PASS, SMTP_FROM
 */
import nodemailer, { type Transporter } from "nodemailer";
import { logger } from "./logger";

let transporter: Transporter | null = null;

export function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_FROM?.trim());
}

function getTransporter(): Transporter {
  if (transporter) return transporter;
  const port = Number(process.env.SMTP_PORT ?? 587);
  const user = process.env.SMTP_USER?.trim();
  const insecure = process.env.SMTP_ALLOW_INSECURE === "true";
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST!.trim(),
    port: Number.isFinite(port) ? port : 587,
    secure: process.env.SMTP_SECURE === "true",
    // Never send codes or credentials over plain text unless explicitly allowed (local test SMTP server only).
    requireTLS: process.env.SMTP_SECURE !== "true" && !insecure,
    ignoreTLS: insecure,
    auth: user ? { user, pass: process.env.SMTP_PASS ?? "" } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return transporter;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export async function sendMail(msg: MailMessage): Promise<void> {
  if (!smtpConfigured()) throw new Error("SMTP is not configured (SMTP_HOST / SMTP_FROM)");
  const info = await getTransporter().sendMail({ from: process.env.SMTP_FROM!.trim(), ...msg });
  logger.info("Email sent", { to: msg.to, subject: msg.subject.replace(/\d{6}/g, "******"), messageId: info.messageId });
}

/** Escapes text for safe interpolation into email HTML. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
