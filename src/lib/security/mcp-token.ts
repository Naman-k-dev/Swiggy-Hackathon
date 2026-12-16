import { NextRequest } from 'next/server';

/**
 * Reads the Swiggy MCP access token from the httpOnly cookie — but ONLY if
 * the cookie carries a valid server HMAC signature (see cookie-signing.ts).
 * Unsigned/forged cookies are ignored, so a client-set cookie can never
 * steer live MCP calls with a fabricated token.
 */
import { cookies } from 'next/headers';
import { verifySignedCookieValue } from '@/lib/security/cookie-signing';
import type { SwiggyTokenResponse } from '@/lib/services/swiggy-mcp-service';

export async function readMcpAccessToken(): Promise<string | undefined> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get('swiggy_mcp_token')?.value;
    const payload = verifySignedCookieValue(raw);
    if (!payload) return undefined;
    const parsed = JSON.parse(payload) as SwiggyTokenResponse;
    return typeof parsed.access_token === 'string' && parsed.access_token ? parsed.access_token : undefined;
  } catch {
    return undefined;
  }
}

export function isLiveMcpToken(token: string | undefined): boolean {
  return Boolean(token && !token.startsWith('swiggy_mcp_sbx_'));
}

export type { NextRequest };
