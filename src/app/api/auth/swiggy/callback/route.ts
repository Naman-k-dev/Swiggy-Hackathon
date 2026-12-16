import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { swiggyMCPService } from '@/lib/services/swiggy-mcp-service';
import { verifySignedCookieValue, signCookieValue, safeEqual } from '@/lib/security/cookie-signing';

/**
 * Swiggy OAuth 2.1 Callback.
 *
 * Hardened contract (all failures → generic error codes, never raw messages):
 * - The PKCE cookie MUST be present and HMAC-verified; unsigned cookies are
 *   treated as absent (a forged cookie can never supply a verifier).
 * - `state` must match (constant-time) or the flow aborts.
 * - A non-empty verifier is required before any token exchange.
 * - Sandbox codes (`sbx_auth_…`, minted only by our authorize route in
 *   `?mode=sandbox`) still complete when state + verifier are valid.
 * - Live exchanges never silently downgrade to sandbox on failure.
 * - The issued token cookie is HMAC-signed; unsigned cookies are ignored
 *   by every reader (see mcp-token.ts).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const providerError = searchParams.get('error');

  const cookieStore = await cookies();
  const storedPkceRaw = cookieStore.get('swiggy_oauth_pkce')?.value;
  const verifiedPkce = verifySignedCookieValue(storedPkceRaw);

  let returnTo = '/dashboard';
  let codeVerifier = '';
  let stateMatches = false;

  if (verifiedPkce) {
    try {
      const parsed = JSON.parse(verifiedPkce);
      const rawReturnTo = typeof parsed.returnTo === 'string' ? parsed.returnTo : '/dashboard';
      returnTo = rawReturnTo.startsWith('/') && !rawReturnTo.startsWith('//') && !rawReturnTo.includes('\\')
        ? rawReturnTo
        : '/dashboard';
      if (typeof parsed.state === 'string' && state && safeEqual(parsed.state, state)) {
        stateMatches = true;
        codeVerifier = typeof parsed.codeVerifier === 'string' ? parsed.codeVerifier : '';
      }
    } catch {
      // Corrupt signed payload — treat as missing flow state.
    }
  }

  // Clear the single-use PKCE cookie regardless of outcome.
  try {
    cookieStore.delete('swiggy_oauth_pkce');
  } catch {
    // deleting an absent cookie is a no-op in most runtimes
  }

  const fail = (genericCode: string) => {
    const redirect = new URL(returnTo, request.url);
    redirect.searchParams.set('swiggy_error', genericCode);
    return NextResponse.redirect(redirect);
  };

  if (providerError) return fail('provider_denied');
  if (!code) return fail('missing_authorization_code');
  if (!verifiedPkce || !stateMatches) return fail('invalid_oauth_state');
  if (!codeVerifier) return fail('invalid_oauth_state');

  try {
    const fallbackRedirectUri = new URL('/api/auth/swiggy/callback', request.url).toString();
    const tokenResponse = await swiggyMCPService.exchangeAuthorizationCode(
      code,
      codeVerifier,
      process.env.SWIGGY_REDIRECT_URI || fallbackRedirectUri
    );

    const signedToken = signCookieValue(JSON.stringify(tokenResponse));
    if (!signedToken) return fail('oauth_not_configured');

    cookieStore.set('swiggy_mcp_token', signedToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: tokenResponse.expires_in || 86400,
    });

    const successRedirect = new URL(returnTo, request.url);
    successRedirect.searchParams.set('swiggy_auth', 'success');
    return NextResponse.redirect(successRedirect);
  } catch {
    // Generic code only — never reflect provider/exception text into a URL.
    return fail('token_exchange_failed');
  }
}
