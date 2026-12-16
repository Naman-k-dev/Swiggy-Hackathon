/**
 * HMAC integrity for server-issued cookies (Swiggy MCP token / OAuth PKCE).
 *
 * The token cookie is httpOnly, but until now nothing prevented a client from
 * forging its contents (tokens steer live MCP calls). We therefore append an
 * HMAC-SHA256 signature keyed by a server secret and verify on read.
 *
 * Secret resolution: `COOKIE_SIGNING_SECRET`, else derived from
 * `SUPABASE_SERVICE_ROLE_KEY` (server-only), else — in dev/demo only — a
 * clearly-labelled dev fallback. If no secret is available in production
 * builds, `signCookieValue` returns null and callers must not issue cookies.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

function getSigningSecret(): string | null {
  const explicit = process.env.COOKIE_SIGNING_SECRET;
  if (explicit && explicit.length >= 16) return explicit;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (serviceKey && serviceKey.length >= 16) return `scc-cookie:${serviceKey}`;
  if (process.env.NODE_ENV !== 'production') return 'scc-dev-signing-secret-do-not-use-in-prod';
  return null;
}

export function hasCookieSigning(): boolean {
  return getSigningSecret() !== null;
}

export function signCookieValue(payload: string): string | null {
  const secret = getSigningSecret();
  if (!secret) return null;
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

/** Verifies `${payload}.${sig}` and returns the payload, or null if tampered. */
export function verifySignedCookieValue(value: string | undefined | null): string | null {
  if (!value) return null;
  const secret = getSigningSecret();
  if (!secret) return null;
  const dot = value.lastIndexOf('.');
  if (dot <= 0) return null;
  const payload = value.slice(0, dot);
  const sig = value.slice(dot + 1);
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return payload;
}

/** Constant-time string comparison (for OAuth state). */
export function safeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
