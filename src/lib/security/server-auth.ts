import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';

/**
 * Server-side auth: resolves the CALLER's Supabase session (never trusts a
 * client-supplied userId). Returns the authenticated user's id, or null.
 *
 * Two transports are accepted because the app has two client session realms:
 * - Supabase Auth users (real accounts): `Authorization: Bearer <access_token>`
 * - Demo personas (local-only, non-UUID ids): header `x-demo-user-id`
 *
 * Demo callers are returned flagged `isDemo` so routes can require a real
 * session for sensitive/read-all operations (pilot export, feedback lists,
 * consent records) while still allowing demo mode to function locally.
 */
export interface ServerAuth {
  userId: string;
  isDemo: boolean;
}

let cachedClient: SupabaseClient | null | undefined;

function getServerClient(): SupabaseClient | null {
  if (cachedClient !== undefined) return cachedClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  cachedClient =
    url && anonKey && !url.includes('your-project') && !anonKey.includes('your-anon-key')
      ? createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
      : null;
  return cachedClient;
}

export async function getServerAuth(req: Request): Promise<ServerAuth | null> {
  // 1) Supabase session bearer token (verified against Supabase Auth).
  const authHeader = req.headers.get('authorization');
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (bearer) {
    const client = getServerClient();
    if (client) {
      try {
        const { data, error } = await client.auth.getUser(bearer);
        if (!error && data.user?.id) return { userId: data.user.id, isDemo: false };
      } catch {
        // fall through to demo check
      }
    }
  }

  // 2) Demo persona header (local demo accounts only, never a real UUID, and only when demo presets are enabled).
  if (process.env.NEXT_PUBLIC_ENABLE_DEMO_PRESETS === 'false') {
    return null;
  }
  const demoId = req.headers.get('x-demo-user-id')?.trim();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(demoId || '');
  if (demoId && !isUuid && demoId.length >= 1 && demoId.length <= 80 && /^[a-zA-Z0-9_-]+$/.test(demoId)) {
    return { userId: demoId, isDemo: true };
  }

  return null;
}

/** True when the caller authenticated as a real (non-demo) Supabase user. */
export function isRealAuth(auth: ServerAuth | null): auth is ServerAuth {
  return Boolean(auth && !auth.isDemo);
}

/** Extracts a best-effort client IP for rate limiting (header may be absent). */
export function clientIp(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown'
  );
}
