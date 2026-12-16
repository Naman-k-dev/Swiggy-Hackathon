import { NextResponse } from 'next/server';
import { getServerAuth, isRealAuth } from '@/lib/security/server-auth';
import { rateLimited } from '@/lib/security/rate-limit';

export async function GET(request: Request) {
  try {
    const auth = await getServerAuth(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Real audit history is per-user; demo mode gets the labelled mock trail.
    // The route no longer accepts a spoofable ?userId= identity.
    if (rateLimited(`audit:${auth.userId}`, 60)) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    if (!isRealAuth(auth)) {
      const mockAuditTrail = [
        {
          id: 'evt-1',
          action: 'Login Successful',
          resourceType: 'auth',
          severity: 'info',
          createdAt: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
        },
        {
          id: 'evt-2',
          action: 'Circle Created',
          resourceType: 'circle',
          resourceId: 'circle-123',
          severity: 'info',
          createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
        },
        {
          id: 'evt-3',
          action: 'BuddyMatch Discovery Opt-in',
          resourceType: 'buddy_match_preferences',
          severity: 'info',
          createdAt: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
        },
        {
          id: 'evt-4',
          action: 'Join Request Approved',
          resourceType: 'circle_join_request',
          resourceId: 'req-456',
          severity: 'info',
          createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
        },
        {
          id: 'evt-5',
          action: 'Suspicious IP Attempt Blocked',
          resourceType: 'auth',
          severity: 'warning',
          createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
        },
      ];
      return NextResponse.json({ success: true, events: mockAuditTrail, demo: true });
    }

    // Authenticated real user: no persisted audit store is wired yet, so we
    // return an honest empty trail instead of fabricated events.
    return NextResponse.json({ success: true, events: [], demo: false });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
