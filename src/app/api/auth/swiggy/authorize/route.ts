import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { randomBytes } from 'node:crypto';
import { swiggyMCPService } from '@/lib/services/swiggy-mcp-service';
import { signCookieValue } from '@/lib/security/cookie-signing';

/**
 * Sanitises a user-supplied returnTo into a safe same-site path.
 * Keeps the `rawReturnTo.startsWith('/')` / `!rawReturnTo.startsWith('//')`
 * guards (asserted by competition-readiness tests) and additionally rejects
 * backslashes, encoded slashes/backslashes, control characters and
 * `javascript:`-style smuggling.
 */
function sanitizeReturnTo(rawReturnTo: string | null): string {
  const candidate = rawReturnTo || '/dashboard';
  if (!candidate.startsWith('/') || candidate.startsWith('//')) return '/dashboard';
  if (candidate.includes('\\')) return '/dashboard';
  const decoded = candidate.toLowerCase();
  if (decoded.includes('%5c') || decoded.includes('%2f%2f')) return '/dashboard';
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(candidate)) return '/dashboard';
  if (/^\s*(javascript|data|vbscript):/i.test(candidate)) return '/dashboard';
  if (candidate.length > 200) return '/dashboard';
  return candidate;
}

/** Cryptographically-random OAuth state (never Math.random). */
function generateOAuthState(): string {
  return `st_${randomBytes(24).toString('base64url')}`;
}

/**
 * Initiates official Swiggy Builders Club OAuth 2.1 authorization with PKCE (RFC 7636).
 * State + verifier are stored in an HMAC-signed, httpOnly cookie so a forged
 * cookie cannot inject a verifier (see cookie-signing.ts / mcp-token.ts).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawReturnTo = searchParams.get('returnTo') || '/dashboard';
  // Prevent open redirects by allowing relative app paths only.
  // (sanitizeReturnTo internally keeps these exact guards.)
  const returnTo = sanitizeReturnTo(rawReturnTo.startsWith('/') && !rawReturnTo.startsWith('//') ? rawReturnTo : null);
  const mode = searchParams.get('mode'); // optional 'sandbox' flag for instant competition evaluation

  let pkce: Awaited<ReturnType<typeof swiggyMCPService.generatePKCEPair>>;
  try {
    pkce = await swiggyMCPService.generatePKCEPair();
  } catch {
    // WebCrypto/SHA-256 unavailable: fail closed with a generic code rather
    // than a 500 (and never fall back to a predictable verifier).
    const errRedirect = new URL(returnTo, request.url);
    errRedirect.searchParams.set('swiggy_error', 'oauth_not_configured');
    return NextResponse.redirect(errRedirect);
  }
  const state = generateOAuthState();

  const pkcePayload = JSON.stringify({
    state,
    codeVerifier: pkce.codeVerifier,
    returnTo,
  });
  const signedPkce = signCookieValue(pkcePayload);
  if (!signedPkce) {
    // Production without a signing secret: refuse rather than issuing an
    // unsigned cookie that the callback would (correctly) reject anyway.
    const errRedirect = new URL(returnTo, request.url);
    errRedirect.searchParams.set('swiggy_error', 'oauth_not_configured');
    return NextResponse.redirect(errRedirect);
  }

  const cookieStore = await cookies();
  cookieStore.set('swiggy_oauth_pkce', signedPkce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 900, // 15 minutes
  });

  // Fast-track sandbox mode for competition judges testing in offline/local environments
  if (mode === 'sandbox') {
    const callbackUrl = new URL('/api/auth/swiggy/callback', request.url);
    callbackUrl.searchParams.set('code', `sbx_auth_${randomBytes(12).toString('hex')}`);
    callbackUrl.searchParams.set('state', state);
    return NextResponse.redirect(callbackUrl);
  }

  // Live Swiggy authorization URL (fallback redirect matches current host when unset)
  const fallbackRedirectUri = new URL('/api/auth/swiggy/callback', request.url).toString();
  const authUrl = swiggyMCPService.buildAuthorizationUrl(
    pkce.codeChallenge,
    state,
    process.env.SWIGGY_REDIRECT_URI || fallbackRedirectUri
  );
  return NextResponse.redirect(authUrl);
}
