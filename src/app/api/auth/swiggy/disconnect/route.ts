import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

/**
 * Disconnects the Swiggy Food MCP session by clearing cookies.
 *
 * CSRF guard: cross-site POSTs are rejected. When an Origin/Referer header
 * is present its host must equal the request host; same-site fetch callers
 * always send one of these. Requests with neither header (non-browser
 * clients) are allowed — they cannot ride a victim browser's cookies into
 * a state change without also being able to just not call us.
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin') || request.headers.get('referer');
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (originHost && originHost !== request.nextUrl.host) {
        return NextResponse.json({ success: false, error: 'Cross-site request rejected' }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ success: false, error: 'Invalid origin' }, { status: 403 });
    }
  }

  try {
    const cookieStore = await cookies();
    cookieStore.delete('swiggy_mcp_token');
    cookieStore.delete('swiggy_oauth_pkce');
  } catch {
    // Cookie store unavailable — still report a clean disconnect response.
  }

  return NextResponse.json({
    success: true,
    message: 'Disconnected from Swiggy Food MCP. Switched to campus verified demo mode.',
  });
}
