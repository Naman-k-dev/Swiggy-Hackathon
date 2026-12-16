import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { swiggyMCPService, SwiggyCartItemPayload } from '@/lib/services/swiggy-mcp-service';
import { readMcpAccessToken, isLiveMcpToken } from '@/lib/security/mcp-token';
import { rateLimited } from '@/lib/security/rate-limit';
import { getServerAuth, clientIp } from '@/lib/security/server-auth';

/**
 * Server-side endpoint for Swiggy Food Cart MCP tools:
 * - GET: Calls get_food_cart tool (only with a server-signed token cookie)
 * - POST: Calls update_food_cart tool with explicit organizer confirmation
 *
 * SAFETY GUARDRAIL:
 * Does NOT place live orders or initiate payments.
 * Prices are re-derived from the server catalog; client-submitted prices are
 * never trusted for totals. Confirmation must be a strict boolean true.
 */
const CartItemSchema = z.object({
  itemId: z.string().min(1).max(120),
  name: z.string().max(200).optional().default(''),
  quantity: z.number().int().min(1).max(50),
  pricePaise: z.number().int().min(0).max(10_000_000).optional(),
  item_price_paise: z.number().int().min(0).max(10_000_000).optional(),
  isVeg: z.boolean().optional(),
  item_is_veg: z.boolean().optional(),
  variants: z.record(z.string(), z.unknown()).optional(),
  addOns: z
    .array(z.object({ id: z.string().max(80), name: z.string().max(120) }).strict())
    .max(20)
    .optional(),
});

const CartPostSchema = z.object({
  restaurantId: z.string().min(1).max(120),
  items: z.array(CartItemSchema).min(1).max(100),
  confirmTransfer: z.literal(true),
});

export async function GET(request: NextRequest) {
  const auth = await getServerAuth(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (rateLimited(`mcp-cart-get:${auth.userId}`, 30)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const accessToken = await readMcpAccessToken();

    if (!accessToken) {
      return NextResponse.json({
        isConnected: false,
        isLive: false,
        mode: 'demo',
        message: 'Not authenticated with Swiggy Food MCP. Using simulated in-app cart.',
        cart: null,
      });
    }

    if (!isLiveMcpToken(accessToken)) {
      return NextResponse.json({
        isConnected: true,
        isLive: false,
        mode: 'sandbox',
        cart: null,
        message: 'Swiggy MCP OAuth Sandbox session active (offline simulated cart).',
        source: 'campus_verified_demo',
      });
    }

    const res = await swiggyMCPService.callMCPTool<{
      cartId: string;
      restaurantId: string;
      items: Array<Record<string, unknown>>;
      bill: Record<string, unknown>;
    }>('get_food_cart', {}, accessToken);

    if (res.success && res.result) {
      return NextResponse.json({
        isConnected: true,
        isLive: true,
        mode: 'live',
        cart: res.result,
        source: 'swiggy_mcp_live',
      });
    }

    return NextResponse.json({
      isConnected: true,
      isLive: false,
      mode: 'demo',
      cart: null,
      message: 'Cart is currently empty or MCP endpoint unavailable.',
      source: 'campus_verified_demo',
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getServerAuth(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (rateLimited(`mcp-cart-post:${auth.userId}`, 20) || rateLimited(`mcp-cart-ip:${clientIp(request)}`, 60)) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    const parsed = CartPostSchema.safeParse(body ?? {});
    if (!parsed.success) {
      const needsConfirm = Boolean(
        body && typeof body === 'object' && 'confirmTransfer' in (body as Record<string, unknown>)
      );
      return NextResponse.json(
        needsConfirm
          ? {
              error: 'Explicit boolean confirmation (confirmTransfer: true) required before modifying personal Swiggy cart.',
              code: 'CONFIRMATION_REQUIRED',
            }
          : { error: 'Invalid cart payload.' },
        { status: 400 }
      );
    }

    // Authoritative prices come from the server catalog, never the client.
    const catalog = swiggyMCPService.getCatalogPriceIndex();
    const typedItems: SwiggyCartItemPayload[] = [];
    for (const i of parsed.data.items) {
      const catalogPrice = catalog.get(i.itemId);
      const pricePaise = catalogPrice ?? 0;
      typedItems.push({
        itemId: i.itemId,
        name: i.name,
        quantity: i.quantity,
        pricePaise,
        isVeg: Boolean(i.isVeg ?? i.item_is_veg),
        variants: i.variants,
        addOns: i.addOns,
      });
    }

    const accessToken = await readMcpAccessToken();
    const result = await swiggyMCPService.updateFoodCart(
      parsed.data.restaurantId,
      typedItems,
      accessToken
    );

    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: 'Cart update failed' }, { status: 500 });
  }
}
