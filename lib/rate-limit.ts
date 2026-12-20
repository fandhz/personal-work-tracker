/**
 * Small fixed-window failure counter for a single-instance app (in memory; resets on restart).
 * Used to throttle login, code verification and password checks per IP and per account.
 * Nginx `limit_req` (deploy/nginx) adds a second, process-independent layer.
 */
interface Bucket {
  count: number;
  first: number;
}

export class FailureLimiter {
  private buckets = new Map<string, Bucket>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  private live(key: string, now: number): Bucket | undefined {
    const b = this.buckets.get(key);
    if (b && now - b.first >= this.windowMs) {
      this.buckets.delete(key);
      return undefined;
    }
    return b;
  }

  /** True when any of the keys has reached the limit. */
  blocked(...keys: string[]): boolean {
    const now = Date.now();
    return keys.some((k) => (this.live(k, now)?.count ?? 0) >= this.max);
  }

  fail(...keys: string[]): void {
    const now = Date.now();
    for (const k of keys) {
      const b = this.live(k, now) ?? { count: 0, first: now };
      this.buckets.set(k, { count: b.count + 1, first: b.first });
    }
    this.prune(now);
  }

  reset(...keys: string[]): void {
    for (const k of keys) this.buckets.delete(k);
  }

  private prune(now: number) {
    if (this.buckets.size < 5000) return;
    for (const [k, b] of this.buckets) if (now - b.first >= this.windowMs) this.buckets.delete(k);
  }
}

const FIFTEEN_MINUTES = 15 * 60 * 1000;

/** Password failures: 10 per IP and 10 per account per 15 minutes. */
export const loginLimiter = new FailureLimiter(10, FIFTEEN_MINUTES);
/** Wrong email codes per IP (each challenge additionally allows only 5 attempts). */
export const codeLimiter = new FailureLimiter(20, FIFTEEN_MINUTES);
/** Wrong current-password attempts on authenticated password/email changes. */
export const reauthLimiter = new FailureLimiter(5, FIFTEEN_MINUTES);
