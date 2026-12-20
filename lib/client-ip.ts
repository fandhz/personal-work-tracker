/**
 * Client IP for rate limiting and audit logs.
 * Behind the bundled Nginx config X-Forwarded-For is overwritten with the real client address.
 * When the app port is exposed directly (no proxy) set TRUST_PROXY=false so a client cannot spoof it.
 */
export function clientIp(req: Request): string {
  if (process.env.TRUST_PROXY === "false") return "direct";
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}
