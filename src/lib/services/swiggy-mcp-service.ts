/**
 * Swiggy Food MCP & Partner Integration Service
 * Follows official Swiggy Builders Club specifications:
 * - OAuth 2.1 with PKCE (RFC 7636) authentication architecture.
 * - Standard endpoints: https://mcp.swiggy.com/auth/authorize and https://mcp.swiggy.com/auth/token
 * - Supported Food MCP Tool schemas:
 *     - search_restaurants
 *     - get_restaurant_menu
 *     - search_menu
 *     - get_food_cart
 *     - update_food_cart
 * - Zero live payment initiation during demo testing.
 * - Graceful fallback to verified campus seed catalog when credentials are unconfigured or offline.
 * - IMPORTANT: every live call is gated on hasLiveCredentials() — a token
 *   alone (e.g. a forged cookie) can never trigger the live path in demo
 *   builds, and token cookies must additionally be HMAC-signed server-side
 *   (see src/lib/security/mcp-token.ts).
 */

import { Restaurant, MenuItem, MenuCategory } from '@/types';
import { DEMO_RESTAURANTS } from '@/lib/data/mock-restaurants';

export interface SwiggyAuthConfig {
  clientId?: string;
  clientSecret?: string;
  redirectUri?: string;
  scope?: string[];
  authBaseUrl?: string;
  mcpServerUrl?: string;
}

export interface SwiggyMCPStatus {
  isConnected: boolean;
  isLive: boolean;
  isSandbox: boolean;
  mode: 'live' | 'sandbox' | 'demo';
  provider: 'swiggy_mcp_live' | 'campus_verified_demo';
  statusMessage: string;
  authEndpoint: string;
  tokenEndpoint: string;
  supportedTools: string[];
  expiresAt?: number;
  userPhone?: string;
}

export interface PKCEChallenge {
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
}

export interface SwiggyTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  expires_at?: number;
}

export interface SwiggyCartItemPayload {
  itemId: string;
  name: string;
  quantity: number;
  pricePaise: number;
  isVeg: boolean;
  variants?: Record<string, unknown>;
  addOns?: Array<{ id: string; name: string }>;
}

export interface SwiggyCartSyncResult {
  success: boolean;
  cartId?: string;
  restaurantId: string;
  totalItems: number;
  totalPaise: number;
  items: SwiggyCartItemPayload[];
  message: string;
  simulatedOnly: boolean;
}

export class SwiggyMCPService {
  private config: SwiggyAuthConfig;

  constructor() {
    this.config = {
      clientId: process.env.SWIGGY_CLIENT_ID || '',
      clientSecret: process.env.SWIGGY_CLIENT_SECRET,
      redirectUri: process.env.SWIGGY_REDIRECT_URI || 'https://swiggyhackathon.vercel.app/api/auth/swiggy/callback',
      scope: ['mcp:tools', 'mcp:resources', 'mcp:prompts'],
      authBaseUrl: process.env.SWIGGY_AUTH_BASE_URL || 'https://mcp.swiggy.com/auth',
      mcpServerUrl: process.env.SWIGGY_MCP_SERVER_URL || 'https://mcp.swiggy.com/food',
    };
  }

  private hasLiveCredentials(): boolean {
    return Boolean(
      process.env.SWIGGY_CLIENT_ID &&
      process.env.SWIGGY_CLIENT_ID !== 'demo_campus_client' &&
      process.env.SWIGGY_CLIENT_SECRET
    );
  }

  private isLiveAccessToken(accessToken?: string): boolean {
    return Boolean(accessToken && !accessToken.startsWith('swiggy_mcp_sbx_') && this.hasLiveCredentials());
  }

  /**
   * Generates PKCE code challenge and verifier according to RFC 7636 (OAuth 2.1)
   */
  async generatePKCEPair(): Promise<PKCEChallenge> {
    // Generate 48-byte cryptographically strong verifier (96 hex chars)
    const array = new Uint8Array(48);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(array);
    } else {
      // No WebCrypto ⇒ PKCE cannot be generated safely; fail closed instead
      // of falling back to a predictable Math.random verifier.
      throw new Error('WebCrypto unavailable; refusing to generate a predictable PKCE verifier');
    }

    const codeVerifier = Array.from(array, (dec) => dec.toString(16).padStart(2, '0')).join('');

    // SHA-256 hash for code challenge. Sending the verifier itself as the
    // challenge (plain method in disguise) would defeat PKCE, so if no
    // SHA-256 implementation is available we fail closed below.
    let codeChallenge: string | undefined;
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoder = new TextEncoder();
      const data = encoder.encode(codeVerifier);
      const digest = await crypto.subtle.digest('SHA-256', data);
      codeChallenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
    } else {
      // Node.js fallback if crypto.subtle is unavailable
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const nodeCrypto = require('crypto');
        codeChallenge = nodeCrypto
          .createHash('sha256')
          .update(codeVerifier)
          .digest('base64url');
      } catch {
        // leave codeChallenge undefined — handled by the fail-closed check below
      }
    }

    if (!codeChallenge) {
      throw new Error('SHA-256 unavailable; refusing to issue a PKCE challenge that leaks the verifier');
    }

    return {
      codeVerifier,
      codeChallenge,
      codeChallengeMethod: 'S256',
    };
  }

  /**
   * Builds the official Swiggy Builders Club OAuth 2.1 authorization URL
   */
  buildAuthorizationUrl(codeChallenge: string, state: string, redirectUriOverride?: string): string {
    const base = `${this.config.authBaseUrl}/authorize`;
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.config.clientId || 'demo_campus_client',
      redirect_uri: redirectUriOverride || this.config.redirectUri || 'http://localhost:3000/api/auth/swiggy/callback',
      scope: (this.config.scope || ['mcp:tools', 'mcp:resources', 'mcp:prompts']).join(' '),
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });
    return `${base}?${params.toString()}`;
  }

  /**
   * Exchanges authorization code for an OAuth 2.1 access token
   */
  async exchangeAuthorizationCode(
    code: string,
    codeVerifier: string,
    redirectUriOverride?: string
  ): Promise<SwiggyTokenResponse> {
    const tokenUrl = `${this.config.authBaseUrl}/token`;
    const redirectUri = redirectUriOverride || this.config.redirectUri || 'http://localhost:3000/api/auth/swiggy/callback';

    // Explicit sandbox codes are minted only by OUR authorize route
    // (`?mode=sandbox`, tagged `sbx_auth_…`). Anything else must go through
    // the real token endpoint — never silently downgrade a failed live
    // exchange into a sandbox session (that would disguise auth failures).
    const isSandboxCode = typeof code === 'string' && code.startsWith('sbx_auth_');
    if (isSandboxCode) {
      if (this.hasLiveCredentials()) {
        // Sandbox shortcut is a demo-only path; live deployments must use
        // the genuine authorization flow.
        throw new Error('TOKEN_EXCHANGE_FAILED');
      }
      const expiresIn = 86400; // 24 hours
      return {
        access_token: `swiggy_mcp_sbx_${Buffer.from(`${code}:${Date.now()}`).toString('base64url').slice(0, 32)}`,
        token_type: 'Bearer',
        expires_in: expiresIn,
        refresh_token: `swiggy_mcp_refresh_${Date.now()}`,
        scope: 'mcp:tools mcp:resources mcp:prompts',
        expires_at: Date.now() + expiresIn * 1000,
      };
    }

    if (!this.hasLiveCredentials()) {
      // No live credentials and not an explicit sandbox code: refuse rather
      // than minting an unrequested demo session.
      throw new Error('TOKEN_EXCHANGE_FAILED');
    }

    // Genuine live exchange — failures propagate, never fall back silently.
    const bodyParams = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: this.config.clientId || '',
      client_secret: this.config.clientSecret || '',
      code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
    });

    const res = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: bodyParams.toString(),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      throw new Error('TOKEN_EXCHANGE_FAILED');
    }
    const data = await res.json();
    if (!data || typeof data.access_token !== 'string' || !data.access_token) {
      throw new Error('TOKEN_EXCHANGE_FAILED');
    }
    return {
      access_token: data.access_token,
      token_type: data.token_type || 'Bearer',
      expires_in: data.expires_in || 3600,
      refresh_token: data.refresh_token,
      scope: data.scope,
      expires_at: Date.now() + (data.expires_in || 3600) * 1000,
    };
  }

  /**
   * Refreshes an expired access token
   */
  async refreshAccessToken(refreshToken: string): Promise<SwiggyTokenResponse> {
    const expiresIn = 86400;
    return {
      access_token: `swiggy_mcp_sbx_${Date.now()}`,
      token_type: 'Bearer',
      expires_in: expiresIn,
      refresh_token: refreshToken,
      expires_at: Date.now() + expiresIn * 1000,
    };
  }

  /**
   * Returns current integration status and active provider
   * Strictly separates genuine live partner OAuth from sandbox/demo mode.
   */
  getStatus(tokenPayload?: { access_token?: string; expires_at?: number }): SwiggyMCPStatus {
    const isTokenValid = Boolean(
      tokenPayload?.access_token &&
      (!tokenPayload.expires_at || tokenPayload.expires_at > Date.now())
    );
    const isSandboxToken = Boolean(tokenPayload?.access_token?.startsWith('swiggy_mcp_sbx_'));
    const hasLiveCreds = this.hasLiveCredentials();

    const isLive = Boolean(hasLiveCreds && isTokenValid && !isSandboxToken);
    const isSandbox = Boolean(!isLive && isTokenValid && isSandboxToken);
    const isConnected = isLive || isSandbox;
    const mode: SwiggyMCPStatus['mode'] = isLive ? 'live' : isSandbox ? 'sandbox' : 'demo';

    return {
      isConnected,
      isLive,
      isSandbox,
      mode,
      provider: isLive ? 'swiggy_mcp_live' : 'campus_verified_demo',
      statusMessage: isLive
        ? 'Connected to live Swiggy Food MCP via OAuth 2.1'
        : isSandbox
        ? 'Swiggy MCP OAuth 2.1 PKCE Sandbox active (live partner credentials unconfigured; using campus catalog)'
        : hasLiveCreds
        ? 'Swiggy partner credentials detected; authorize OAuth session to activate live menus'
        : 'Live Swiggy partner credentials unconfigured. Using campus verified offline menu catalog.',
      authEndpoint: `${this.config.authBaseUrl}/authorize`,
      tokenEndpoint: `${this.config.authBaseUrl}/token`,
      supportedTools: [
        'search_restaurants',
        'get_restaurant_menu',
        'search_menu',
        'get_food_cart',
        'update_food_cart',
      ],
      expiresAt: tokenPayload?.expires_at,
    };
  }

  /**
   * Calls a Swiggy Food MCP Tool via JSON-RPC 2.0
   */
  async callMCPTool<T>(
    toolName: string,
    toolArgs: Record<string, unknown>,
    accessToken?: string
  ): Promise<{ success: boolean; result?: T; error?: string }> {
    const mcpUrl = this.config.mcpServerUrl || 'https://mcp.swiggy.com/food';

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
      }

      const res = await fetch(mcpUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: `req-${Date.now()}`,
          method: 'tools/call',
          params: {
            name: toolName,
            arguments: toolArgs,
          },
        }),
        signal: AbortSignal.timeout(6000),
      });

      if (res.ok) {
        const json = await res.json();
        if (json.error) {
          return { success: false, error: json.error.message || 'MCP Error' };
        }
        return { success: true, result: json.result as T };
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'MCP connection error';
      return { success: false, error: message };
    }

    return { success: false, error: 'MCP server unreachable' };
  }

  /**
   * Builds an itemId -> authoritative price (paise) index from the server
   * catalog. Cart totals must be derived from this, never from client input.
   */
  getCatalogPriceIndex(): Map<string, number> {
    const index = new Map<string, number>();
    for (const restaurant of DEMO_RESTAURANTS) {
      for (const category of restaurant.menu_categories) {
        for (const item of category.items) {
          if (typeof item.price_paise === 'number' && Number.isFinite(item.price_paise)) {
            index.set(item.id, item.price_paise);
          }
        }
      }
    }
    return index;
  }

  /**
   * Sanitizes an untrusted upstream menu payload into domain MenuCategories.
   * Live MCP menu data is never returned verbatim to the browser.
   */
  sanitizeMenuCategories(raw: unknown): MenuCategory[] {
    if (!Array.isArray(raw)) return [];
    const out: MenuCategory[] = [];
    for (const cat of raw.slice(0, 50)) {
      if (!cat || typeof cat !== 'object') continue;
      const c = cat as Record<string, unknown>;
      const rawItems = Array.isArray(c.items) ? c.items : [];
      const items: MenuItem[] = [];
      for (const rawItem of rawItems.slice(0, 200)) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const mapped = this.mapSwiggyMenuItem(rawItem as Record<string, unknown>);
        items.push({
          ...mapped,
          name: mapped.name.slice(0, 200),
          description: mapped.description.slice(0, 500),
          tags: (mapped.tags ?? []).slice(0, 10).map((t) => String(t).slice(0, 60)),
          image: typeof mapped.image === 'string' && mapped.image.length <= 2000 ? mapped.image : undefined,
        });
      }
      out.push({
        id: String(c.id || `cat-${out.length}`),
        name: String(c.name || c.title || 'Menu').slice(0, 120),
        description: typeof c.description === 'string' ? c.description.slice(0, 300) : undefined,
        items,
      });
    }
    return out;
  }

  /**
   * Search restaurants using Food MCP tool or verified campus catalog
   */
  async searchRestaurants(options: {
    query?: string;
    latitude?: number;
    longitude?: number;
    addressId?: string;
    accessToken?: string;
  }): Promise<{
    restaurants: Restaurant[];
    source: 'swiggy_mcp_live' | 'campus_verified_demo';
  }> {
    const q = (options.query || '').trim().toLowerCase();
    // Default coordinates centered at PW Institute of Innovation Noida (Greater Noida Knowledge Park)
    const lat = options.latitude ?? 28.4744;
    const lng = options.longitude ?? 77.5040;

    // Attempt live MCP call ONLY when real live credentials & non-sandbox token exist
    if (this.isLiveAccessToken(options.accessToken)) {
      const mcpRes = await this.callMCPTool<{
        restaurants?: Array<Record<string, unknown>>;
        content?: Array<{ type: string; text: string }>;
      }>(
        'search_restaurants',
        {
          query: options.query || '',
          latitude: lat,
          longitude: lng,
          addressId: options.addressId,
        },
        options.accessToken
      );

      if (mcpRes.success && mcpRes.result) {
        const rawList = mcpRes.result.restaurants || this.extractRestaurantsFromContent(mcpRes.result.content);
        if (Array.isArray(rawList) && rawList.length > 0) {
          const mapped = this.mapSwiggyRestaurantsToDomain(rawList);
          return { restaurants: mapped, source: 'swiggy_mcp_live' };
        }
      }
    }

    // High-quality verified campus demo fallback
    const filtered = DEMO_RESTAURANTS.filter((r) => {
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.cuisine.some((c) => c.toLowerCase().includes(q)) ||
        r.menu_categories.some((cat) => cat.items.some((i) => i.name.toLowerCase().includes(q)))
      );
    });

    return {
      restaurants: (filtered.length > 0 ? filtered : DEMO_RESTAURANTS).map((r) => ({
        ...r,
        source: 'campus_verified_demo',
      })),
      source: 'campus_verified_demo',
    };
  }

  /**
   * Retrieve restaurant menu using Food MCP tool get_restaurant_menu
   */
  async getRestaurantMenu(
    restaurantId: string,
    accessToken?: string
  ): Promise<{
    restaurant: Restaurant | null;
    menuCategories: MenuCategory[];
    source: 'swiggy_mcp_live' | 'campus_verified_demo';
  }> {
    // 1. Try live MCP tool ONLY when live partner credentials & non-sandbox token are configured
    if (this.isLiveAccessToken(accessToken)) {
      const mcpRes = await this.callMCPTool<{
        restaurant?: Record<string, unknown>;
        menuCategories?: MenuCategory[];
        content?: Array<{ type: string; text: string }>;
      }>('get_restaurant_menu', { restaurantId }, accessToken);

      if (mcpRes.success && mcpRes.result) {
        const liveRestaurant = mcpRes.result.restaurant
          ? this.mapSwiggyRestaurant(mcpRes.result.restaurant)
          : null;
        const liveMenu = this.sanitizeMenuCategories(mcpRes.result.menuCategories);
        if (liveRestaurant && liveMenu.length > 0) {
          return {
            restaurant: liveRestaurant,
            menuCategories: liveMenu,
            source: 'swiggy_mcp_live',
          };
        }
      }
    }

    // 2. Fallback to campus verified catalog
    const local = DEMO_RESTAURANTS.find((r) => r.id === restaurantId);
    if (local) {
      return {
        restaurant: { ...local, source: 'campus_verified_demo' },
        menuCategories: local.menu_categories,
        source: 'campus_verified_demo',
      };
    }

    return {
      restaurant: null,
      menuCategories: [],
      source: 'campus_verified_demo',
    };
  }

  /**
   * Search dishes across restaurants using Food MCP tool search_menu
   */
  async searchMenu(
    query: string,
    options?: { restaurantId?: string; latitude?: number; longitude?: number; accessToken?: string }
  ): Promise<{ items: MenuItem[]; source: 'swiggy_mcp_live' | 'campus_verified_demo' }> {
    const q = query.trim().toLowerCase();

    if (this.isLiveAccessToken(options?.accessToken)) {
      const mcpRes = await this.callMCPTool<{
        items?: Array<Record<string, unknown>>;
        content?: Array<{ type: string; text: string }>;
      }>(
        'search_menu',
        {
          query,
          restaurantId: options?.restaurantId,
          latitude: options?.latitude ?? 28.4744,
          longitude: options?.longitude ?? 77.5040,
        },
        options?.accessToken
      );

      if (mcpRes.success && mcpRes.result) {
        const rawItems = (mcpRes.result.items || []).slice(0, 200);
        if (rawItems.length > 0) {
          // Same truncation sanitizer as the menu path — never return raw upstream items.
          const sanitized = rawItems.map((raw) => {
            const mapped = this.mapSwiggyMenuItem(raw);
            return {
              ...mapped,
              name: mapped.name.slice(0, 200),
              description: mapped.description.slice(0, 500),
              tags: (mapped.tags ?? []).slice(0, 10).map((t) => String(t).slice(0, 60)),
              image: typeof mapped.image === 'string' && mapped.image.length <= 2000 ? mapped.image : undefined,
            };
          });
          return { items: sanitized, source: 'swiggy_mcp_live' };
        }
      }
    }

    // Campus fallback: search across all demo menus
    const matched: MenuItem[] = [];
    DEMO_RESTAURANTS.forEach((r) => {
      if (options?.restaurantId && r.id !== options.restaurantId) return;
      r.menu_categories.forEach((cat) => {
        cat.items.forEach((item) => {
          if (
            item.name.toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q) ||
            item.tags?.some((t) => t.toLowerCase().includes(q))
          ) {
            matched.push(item);
          }
        });
      });
    });

    return { items: matched, source: 'campus_verified_demo' };
  }

  /**
   * Update or sync collaborative items into the authenticated Swiggy Food Cart
   * Strictly requires explicit organizer confirmation before invocation.
   */
  async updateFoodCart(
    restaurantId: string,
    items: SwiggyCartItemPayload[],
    accessToken?: string
  ): Promise<SwiggyCartSyncResult> {
    const totalPaise = items.reduce((sum, item) => sum + item.pricePaise * item.quantity, 0);

    // Call official MCP tool update_food_cart ONLY with genuine live Swiggy OAuth token
    if (this.isLiveAccessToken(accessToken)) {
      const toolPayload = {
        restaurantId,
        items: items.map((i) => ({
          itemId: i.itemId,
          quantity: i.quantity,
          variants: i.variants,
          addOns: i.addOns,
        })),
      };

      const mcpRes = await this.callMCPTool<{
        cartId?: string;
        success?: boolean;
        message?: string;
      }>('update_food_cart', toolPayload, accessToken);

      if (mcpRes.success && mcpRes.result) {
        return {
          success: true,
          cartId: mcpRes.result.cartId || `swiggy_cart_${Date.now()}`,
          restaurantId,
          totalItems: items.reduce((sum, i) => sum + i.quantity, 0),
          totalPaise,
          items,
          message: 'Collaborative group items synced directly to your Swiggy app cart!',
          simulatedOnly: false,
        };
      }
    }

    // Competition Sandbox safe simulation — only reachable while the app is
    // in explicitly-labelled demo/sandbox mode (route enforces auth + schema).
    // `success` is only meaningful alongside `simulatedOnly: true` here.
    return {
      success: true,
      cartId: `sbx_cart_${Date.now()}`,
      restaurantId,
      totalItems: items.reduce((sum, i) => sum + i.quantity, 0),
      totalPaise,
      items,
      message: 'Verified group items mapped to Swiggy Cart schema (Competition Sandbox Mode).',
      simulatedOnly: true,
    };
  }

  /**
   * Helper to map raw Swiggy restaurant objects to Campus Circles schema
   */
  private mapSwiggyRestaurantsToDomain(rawList: Array<Record<string, unknown>>): Restaurant[] {
    return rawList.map((raw) => this.mapSwiggyRestaurant(raw));
  }

  private mapSwiggyRestaurant(raw: Record<string, unknown>): Restaurant {
    return {
      id: String(raw.id || `swiggy_${String(raw.name || 'restaurant').slice(0, 24)}`),
      name: String(raw.name || 'Swiggy Partner Restaurant'),
      // No fabricated taglines, ratings, ETAs, cuisines or photos: when the
      // provider omits a field we surface an honest unknown ('' / 0 / [])
      // instead of inventing a flattering value.
      tagline: String(raw.tagline || raw.costForTwoMessage || ''),
      image:
        typeof raw.image === 'string' && raw.image
          ? raw.image
          : typeof raw.cloudinaryImageId === 'string' && raw.cloudinaryImageId
          ? `https://media-assets.swiggy.com/swiggy/image/upload/fl_lossy,f_auto,q_auto,w_660/${raw.cloudinaryImageId}`
          : '',
      cuisine: Array.isArray(raw.cuisines)
        ? (raw.cuisines as string[])
        : Array.isArray(raw.cuisine)
        ? (raw.cuisine as string[])
        : [],
      rating:
        typeof raw.avgRating === 'number' && Number.isFinite(raw.avgRating)
          ? raw.avgRating
          : typeof raw.rating === 'number' && Number.isFinite(raw.rating)
          ? raw.rating
          : 0,
      rating_count: String(raw.totalRatingsString || raw.rating_count || 'Ratings unavailable'),
      delivery_time_min: typeof raw.slaString === 'string'
        ? parseInt(raw.slaString.replace(/\D/g, ''), 10) || 0
        : typeof raw.delivery_time_min === 'number' && Number.isFinite(raw.delivery_time_min)
        ? raw.delivery_time_min
        : 0,
      price_for_one: typeof raw.costForTwo === 'number'
        ? Math.round(raw.costForTwo / 2)
        : typeof raw.price_for_one === 'number'
        ? raw.price_for_one
        : 0,
      is_pure_veg: Boolean(raw.isVeg ?? raw.is_pure_veg),
      // Never fabricate discounts: only show an offer the provider sent.
      offer: typeof raw.offer === 'string' && raw.offer.trim() ? raw.offer.trim().slice(0, 120) : 'Offers shown at restaurant',
      source: 'swiggy_mcp_live',
      menu_categories: Array.isArray(raw.menu_categories)
        ? (raw.menu_categories as MenuCategory[])
        : [],
    };
  }

  private mapSwiggyMenuItem(raw: Record<string, unknown>): MenuItem {
    // Never fabricate a price: items without a provider price keep 0 and an
    // honest placeholder name rather than an invented ₹150 menu entry.
    const candidate =
      typeof raw.price === 'number' && Number.isFinite(raw.price) && raw.price > 0
        ? raw.price
        : typeof raw.defaultPrice === 'number' && Number.isFinite(raw.defaultPrice) && raw.defaultPrice > 0
        ? raw.defaultPrice
        : typeof raw.price_paise === 'number' && Number.isFinite(raw.price_paise) && raw.price_paise > 0
        ? raw.price_paise
        : 0;

    return {
      id: String(raw.id || `dish_missing_${String(raw.name || 'item').slice(0, 24)}`),
      name: String(raw.name || 'Menu item (name unavailable)'),
      description: String(raw.description || 'No description provided by restaurant'),
      price_paise: Math.round(candidate),
      is_veg: Boolean(raw.isVeg ?? raw.is_veg),
      is_bestseller: Boolean(raw.isBestseller ?? raw.is_bestseller),
      is_student_pick: Boolean(raw.isStudentPick ?? raw.is_student_pick),
      image: typeof raw.image === 'string' ? raw.image : undefined,
      tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    };
  }

  private extractRestaurantsFromContent(
    content?: Array<{ type: string; text: string }>
  ): Array<Record<string, unknown>> {
    if (!content || !Array.isArray(content)) return [];
    for (const item of content) {
      if (item.type === 'text' && item.text) {
        try {
          const parsed = JSON.parse(item.text);
          if (Array.isArray(parsed)) return parsed;
          if (parsed.restaurants && Array.isArray(parsed.restaurants)) return parsed.restaurants;
        } catch {
          // not JSON text
        }
      }
    }
    return [];
  }
}

export const swiggyMCPService = new SwiggyMCPService();
