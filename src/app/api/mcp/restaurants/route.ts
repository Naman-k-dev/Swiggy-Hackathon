import { NextRequest, NextResponse } from 'next/server';
import { swiggyMCPService } from '@/lib/services/swiggy-mcp-service';
import { readMcpAccessToken } from '@/lib/security/mcp-token';
import { getServerAuth } from '@/lib/security/server-auth';
import { rateLimited } from '@/lib/security/rate-limit';

/**
 * Endpoint for discovering restaurants via Swiggy Food MCP search_restaurants tool.
 * Falls back to campus verified offline catalog if unauthenticated or demo mode requested.
 * Query params are validated (coords in range, bounded query length, enum mode).
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await getServerAuth(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (rateLimited(`mcp-restaurants:${auth.userId}`, 60)) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const { searchParams } = new URL(request.url);
    const query = (searchParams.get('q') || '').slice(0, 200);
    const forceMode = searchParams.get('mode');
    if (forceMode !== null && forceMode !== 'demo' && forceMode !== 'live') {
      return NextResponse.json({ error: 'Invalid mode parameter' }, { status: 400 });
    }

    let lat = 28.4744;
    let lng = 77.5040;
    const latRaw = searchParams.get('lat');
    const lngRaw = searchParams.get('lng');
    if (latRaw !== null) {
      lat = parseFloat(latRaw);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
        return NextResponse.json({ error: 'Invalid lat parameter' }, { status: 400 });
      }
    }
    if (lngRaw !== null) {
      lng = parseFloat(lngRaw);
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
        return NextResponse.json({ error: 'Invalid lng parameter' }, { status: 400 });
      }
    }

    const accessToken = forceMode === 'demo' ? undefined : await readMcpAccessToken();

    const { restaurants, source } = await swiggyMCPService.searchRestaurants({
      query,
      latitude: lat,
      longitude: lng,
      accessToken,
    });

    return NextResponse.json({
      restaurants,
      source,
      count: restaurants.length,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
