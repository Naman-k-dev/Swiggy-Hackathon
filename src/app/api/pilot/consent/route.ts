import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { pilotLabService } from '@/lib/pilot/pilot-lab-service';
import { sanitizeInputString } from '@/lib/security/circleguard';
import { getServerAuth } from '@/lib/security/server-auth';
import { rateLimited } from '@/lib/security/rate-limit';

/**
 * Consent is bound to the AUTHENTICATED caller. Any client-supplied userId
 * is ignored — nobody can grant/withdraw consent (or read another student's
 * consent record) on someone else's behalf.
 */
const ConsentSchema = z.object({
  userId: z.string().max(120).optional(), // ignored; kept for backward compatibility
  studentName: z.string().min(1).max(120),
  consentGiven: z.boolean(),
  studyCohort: z.string().max(120).default('PW IOI Noida - Batch 2026'),
  action: z.enum(['grant', 'withdraw']).default('grant'),
});

export async function POST(req: NextRequest) {
  const auth = await getServerAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (rateLimited(`pilot-consent:${auth.userId}`, 20)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid consent payload' }, { status: 400 });
  }
  const parsed = ConsentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid consent payload' }, { status: 400 });
  }

  try {
    const data = parsed.data;
    if (data.action === 'withdraw') {
      pilotLabService.withdrawConsent(auth.userId);
      return NextResponse.json({
        success: true,
        message: 'Pilot research consent withdrawn. All personal survey responses purged.',
      });
    }
    const consent = pilotLabService.recordConsent({
      userId: auth.userId,
      studentName: sanitizeInputString(data.studentName),
      consentGiven: data.consentGiven,
      studyCohort: sanitizeInputString(data.studyCohort),
    });
    return NextResponse.json({
      success: true,
      message: 'Informed research consent recorded.',
      consent,
    });
  } catch {
    return NextResponse.json({ error: 'Consent recording failed' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const auth = await getServerAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (rateLimited(`pilot-consent-get:${auth.userId}`, 30)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  // Only the caller's OWN consent record is ever returned (?userId= is ignored).
  return NextResponse.json({
    hasConsented: pilotLabService.hasConsented(auth.userId),
    consent: pilotLabService.getConsent(auth.userId),
  });
}
