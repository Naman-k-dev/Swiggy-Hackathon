/**
 * Server-side rate limiting for API routes.
 *
 * - `rateLimitedAsync`: Uses Upstash Redis REST (`UPSTASH_REDIS_REST_URL` +
 *   `UPSTASH_REDIS_REST_TOKEN`) for distributed serverless rate limiting when
 *   configured, falling back to in-memory defense-in-depth otherwise.
 * - `rateLimited`: Synchronous in-memory bucket (defense-in-depth per instance).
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

export async function rateLimitedAsync(key: string, max: number, windowMs = 60_000): Promise<boolean> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (redisUrl && redisToken) {
    try {
      const windowKey = `rl:${key}:${Math.floor(Date.now() / windowMs)}`;
      const res = await fetch(`${redisUrl.replace(/\/$/, '')}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redisToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', windowKey],
          ['PEXPIRE', windowKey, String(windowMs)],
        ]),
      });
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: number }>;
        const count = Number(data?.[0]?.result ?? 0);
        if (count > 0) return count > max;
      }
    } catch {
      // Fall through to in-memory defense-in-depth if Redis is temporarily unreachable
    }
  }
  return rateLimited(key, max, windowMs);
}
