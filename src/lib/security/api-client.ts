'use client';

import { supabase } from '@/lib/supabase/client';

/**
 * Builds headers identifying the current caller to API routes:
 * - Real Supabase users: `Authorization: Bearer <access_token>` (server-verified)
 * - Demo personas (non-UUID ids): `x-demo-user-id: <id>`
 *
 * The server NEVER trusts a body/query userId; it resolves identity from
 * these headers. Callers pass their current user id (demo) so demo mode
 * keeps working without a Supabase session.
 */
export async function authHeaders(userId?: string | null): Promise<Record<string, string>> {
  try {
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (token) return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // fall through to demo header
  }
  if (userId) return { 'x-demo-user-id': userId };
  return {};
}
