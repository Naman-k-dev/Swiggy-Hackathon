import { NextRequest, NextResponse } from 'next/server';
import { swiggyMCPService } from '@/lib/services/swiggy-mcp-service';
import { readMcpAccessToken } from '@/lib/security/mcp-token';
import { getServerAuth } from '@/lib/security/server-auth';
import { rateLimited } from '@/lib/security/rate-limit';

interface Context {
  params: Promise<{
    id: string;
  }>;
}

/**
 * Endpoint to retrieve restaurant menu using Swiggy Food MCP get_restaurant_menu tool.
 * The id is length-bounded; live upstream menus are re-mapped through the
 * domain mapper (never returned verbatim).
 */
export async function GET(request: NextRequest, { params }: Context) {
  try {
    const auth = await getServerAuth(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (rateLimited(`mcp-menu:${auth.userId}`, 60)) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const resolvedParams = await params;
    const restaurantId = resolvedParams.id;
    if (!restaurantId || restaurantId.length > 120) {
      return NextResponse.json({ error: 'Invalid restaurant id' }, { status: 400 });
    }

    const accessToken = await readMcpAccessToken();
    const result = await swiggyMCPService.getRestaurantMenu(restaurantId, accessToken);

    if (!result.restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    return NextResponse.json({
      restaurant: result.restaurant,
      menuCategories: result.menuCategories,
      source: result.source,
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
