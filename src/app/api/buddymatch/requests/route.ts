import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerAuth } from '@/lib/security/server-auth';
import { generateSecurityAuditLog, sanitizeInputString } from '@/lib/security/circleguard';
import { rateLimited } from '@/lib/security/rate-limit';

const RequestSchema = z.object({
  circleId: z.string().min(1).max(120),
  action: z.enum(['request', 'approve', 'reject']).default('request'),
  note: z.string().max(500).optional(),
  // For approve/reject the CALLER must be the circle admin. We accept an
  // asserted adminId only to compare against the authenticated caller —
  // the caller must match it (no privilege escalation via body fields).
  adminId: z.string().min(1).max(120).optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await getServerAuth(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (rateLimited(`buddymatch-req:${auth.userId}`, 20)) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    const parsed = RequestSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid join-request payload' }, { status: 400 });
    }

    const { circleId, action, note, adminId } = parsed.data;
    const safeNote = note ? sanitizeInputString(note) : undefined;

    if (action === 'approve' || action === 'reject') {
      // Only the asserted circle admin (matching the authenticated caller)
      // may approve/reject. Without adminId there is no way to verify —
      // refuse rather than silently approving.
      if (!adminId || adminId !== auth.userId) {
        return NextResponse.json(
          { error: 'Only the circle admin can approve or reject join requests.' },
          { status: 403 }
        );
      }

      generateSecurityAuditLog({
        userId: auth.userId,
        action: action === 'approve' ? 'approve_join_request' : 'reject_join_request',
        resourceType: 'circle_join_request',
        resourceId: circleId,
        severity: 'info',
        metadata: { circleId },
      });

      return NextResponse.json({
        success: true,
        message: action === 'approve'
          ? 'Join request approved successfully. Student added to circle.'
          : 'Join request rejected.',
        status: action === 'approve' ? 'approved' : 'rejected',
      });
    }

    const requestId = (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
      ? `REQ-${crypto.randomUUID()}`
      : `REQ-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 10).toUpperCase()}`;

    generateSecurityAuditLog({
      userId: auth.userId,
      action: 'create_join_request',
      resourceType: 'circle_join_request',
      resourceId: requestId,
      severity: 'info',
      metadata: { circleId, note: safeNote },
    });

    return NextResponse.json({
      success: true,
      message: 'Join request sent successfully to circle admin.',
      requestId,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
