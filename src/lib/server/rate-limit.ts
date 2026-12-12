import 'server-only';

// Fixed-window limiter held in memory. Hostinger runs one persistent Node process, so this is effective there.
// If you ever run several instances behind a load balancer, move this to MySQL or Redis.
type Bucket = { count: number; reset: number };
const g = globalThis as unknown as { __vcRate?: Map<string, Bucket> };
const buckets = (g.__vcRate ||= new Map());

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    if (buckets.size > 20000) for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
    return { ok: true, retryAfter: 0 };
  }
  b.count += 1;
  if (b.count > limit) return { ok: false, retryAfter: Math.ceil((b.reset - now) / 1000) };
  return { ok: true, retryAfter: 0 };
}
