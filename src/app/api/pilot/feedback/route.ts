import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { pilotLabService } from '@/lib/pilot/pilot-lab-service';
import { sanitizeInputString } from '@/lib/security/circleguard';
import { getServerAuth, isRealAuth } from '@/lib/security/server-auth';
import { rateLimited } from '@/lib/security/rate-limit';

/**
 * Post-order feedback is bound to the authenticated caller. Listing real
 * feedback requires a verified account; demo callers only ever see the
 * seeded simulated records.
 */
const FeedbackSchema = z.object({
  orderId: z.string().min(1).max(120),
  circleId: z.string().min(1).max(120),
  userId: z.string().max(120).optional(), // ignored; identity comes from auth
  wasFlowEasy: z.boolean(),
  satisfactionScore: z.number().int().min(1).max(5),
  confusingStep: z.string().max(500).optional(),
  wouldUseAgain: z.boolean(),
  improvementSuggestions: z.string().max(800).optional(),
  isSimulatedDemo: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const auth = await getServerAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (rateLimited(`pilot-feedback:${auth.userId}`, 10)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid post-order feedback payload' }, { status: 400 });
  }
  const parsed = FeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid post-order feedback payload' }, { status: 400 });
  }

  try {
    const data = parsed.data;
    const record = pilotLabService.submitSessionFeedback({
      orderId: data.orderId,
      circleId: data.circleId,
      userId: auth.userId,
      wasFlowEasy: data.wasFlowEasy,
      satisfactionScore: data.satisfactionScore,
      confusingStep: data.confusingStep ? sanitizeInputString(data.confusingStep) : undefined,
      wouldUseAgain: data.wouldUseAgain,
      improvementSuggestions: data.improvementSuggestions ? sanitizeInputString(data.improvementSuggestions) : undefined,
      isSimulatedDemo: Boolean(data.isSimulatedDemo) || auth.isDemo,
    });
    return NextResponse.json({
      success: true,
      message: 'Post-order pilot feedback submitted successfully.',
      feedbackId: record.id,
    });
  } catch {
    return NextResponse.json({ error: 'Feedback submission failed' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const auth = await getServerAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (rateLimited(`pilot-feedback-get:${auth.userId}`, 30)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  const includeDemo = new URL(req.url).searchParams.get('includeDemo') === 'true';
  // Demo callers never receive real records (which embed user/order ids).
  const list = isRealAuth(auth)
    ? pilotLabService.getSessionFeedback(includeDemo)
    : pilotLabService.getSessionFeedback(true).filter((f) => f.isSimulatedDemo);
  return NextResponse.json({
    success: true,
    count: list.length,
    feedback: list,
  });
}
