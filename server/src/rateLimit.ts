import type { IncomingMessage } from 'node:http';

/** Fixed-window in-memory limiter. Counters are swept opportunistically. */
export class RateLimiter {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly now: () => number) {}

  public consume(key: string, max: number, windowMs: number): boolean {
    const now = this.now();
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      if (this.buckets.size > 5000) this.sweep(now);
      return true;
    }
    if (bucket.count >= max) return false;
    bucket.count += 1;
    return true;
  }

  private sweep(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }
}

/** Best-effort client IP. Only trusted proxies (TRUST_PROXY=1) may set X-Forwarded-For. */
export function clientIp(req: IncomingMessage, trustProxy: boolean): string {
  const remote = req.socket.remoteAddress ?? 'unknown';
  if (trustProxy) {
    const header = req.headers['x-forwarded-for'];
    if (typeof header === 'string') {
      const first = header.split(',')[0]?.trim();
      if (first) return first;
    }
  }
  return remote;
}
