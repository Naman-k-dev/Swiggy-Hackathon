/**
 * Shared in-memory rate limiting for API routes.
 *
 * Limitation: state lives per serverless instance and resets on cold start.
 * This is defense-in-depth against casual abuse/spam, not a distributed
 * quota. Swap for Upstash/Redis when deployed at scale.
 */
const buckets = new Map<string, { count: number; windowStart: number }>();

export function rateLimited(key: string, max: number, windowMs = 60_000): boolean {
  const now = Date.now();
  // Opportunistic eviction so the map cannot grow unboundedly.
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (now - v.windowStart > windowMs) buckets.delete(k);
    }
  }
  const entry = buckets.get(key);
  if (!entry || now - entry.windowStart > windowMs) {
    buckets.set(key, { count: 1, windowStart: now });
    return false;
  }
  entry.count += 1;
  return entry.count > max;
}
