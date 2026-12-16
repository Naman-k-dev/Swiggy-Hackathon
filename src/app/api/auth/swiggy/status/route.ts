import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { swiggyMCPService, SwiggyTokenResponse } from '@/lib/services/swiggy-mcp-service';
import { verifySignedCookieValue } from '@/lib/security/cookie-signing';

/**
 * Returns the current authenticated status of Swiggy Food MCP.
 * Never exposes the raw token secret to client components.
 *
 * The token cookie is only trusted when it carries a valid server HMAC
 * signature — an unsigned/forged cookie reads as "not connected". Any
 * unexpected error degrades to a structured demo status instead of a 500.
 */
export async function GET() {
  try {
    const cookieStore = await cookies();
    const tokenCookie = cookieStore.get('swiggy_mcp_token')?.value;
    const verified = verifySignedCookieValue(tokenCookie);

    let tokenData: SwiggyTokenResponse | undefined;
    if (verified) {
      try {
        const parsed = JSON.parse(verified) as SwiggyTokenResponse;
        if (parsed && typeof parsed.access_token === 'string') tokenData = parsed;
      } catch {
        // invalid signed payload shape
      }
    }

    const status = swiggyMCPService.getStatus(tokenData);

    return NextResponse.json({
      authenticated: status.isConnected,
      isConnected: status.isConnected,
      isLive: status.isLive,
      isSandbox: status.isSandbox,
      mode: status.mode,
      provider: status.provider,
      statusMessage: status.statusMessage,
      expiresAt: status.expiresAt,
      supportedTools: status.supportedTools,
    });
  } catch {
    return NextResponse.json({
      authenticated: false,
      isConnected: false,
      isLive: false,
      isSandbox: false,
      mode: 'demo',
      provider: 'campus_verified_demo',
      statusMessage: 'Status unavailable — using campus verified demo catalog.',
      expiresAt: undefined,
      supportedTools: ['search_restaurants', 'get_restaurant_menu', 'search_menu', 'get_food_cart', 'update_food_cart'],
    });
  }
}
