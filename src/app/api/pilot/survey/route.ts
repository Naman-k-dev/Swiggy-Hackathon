import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { pilotLabService } from '@/lib/pilot/pilot-lab-service';
import { sanitizeInputString } from '@/lib/security/circleguard';
import { getServerAuth, isRealAuth } from '@/lib/security/server-auth';
import { rateLimited } from '@/lib/security/rate-limit';

/**
 * Survey submissions are bound to the authenticated caller (body userId is
 * ignored). Real (non-simulated) submissions require recorded pilot consent;
 * simulated demo submissions are permitted for demo personas only and are
 * labelled `isSimulatedDemo` so they never pollute real aggregates.
 */
const SurveySchema = z.object({
  userId: z.string().max(120).optional(), // ignored; identity comes from auth
  studentName: z.string().min(1).max(120),
  orderingFrequency: z.enum(['daily', 'multiple_times_week', 'once_a_week', 'rarely']),
  friendsOrderingFrequency: z.enum(['daily', 'multiple_times_week', 'once_a_week', 'rarely']),
  coordinationProblems: z.array(z.string().min(1).max(120)).min(1).max(20),
  typicalBudgetRange: z.enum(['under_150', '150_250', '250_400', 'above_400']),
  timeSpentChoosingMins: z.enum(['under_5', '5_15', '15_30', 'above_30']),
  splittingDifficultyScore: z.number().int().min(1).max(5),
  deliveryCoordinationDifficulty: z.number().int().min(1).max(5),
  willingnessToReuse: z.number().int().min(1).max(5),
  mostUsefulFeature: z.string().min(1).max(200),
  leastUsefulFeature: z.string().min(1).max(200),
  writtenSuggestions: z.string().max(1000).optional(),
  isSimulatedDemo: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const auth = await getServerAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (rateLimited(`pilot-survey:${auth.userId}`, 10)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid survey submission' }, { status: 400 });
  }
  const parsed = SurveySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid survey submission' }, { status: 400 });
  }

  const data = parsed.data;
  const isSimulatedDemo = Boolean(data.isSimulatedDemo) || auth.isDemo;
  if (!isSimulatedDemo && !pilotLabService.hasConsented(auth.userId)) {
    return NextResponse.json(
      { error: 'Pilot consent is required before submitting a real survey.' },
      { status: 403 }
    );
  }

  try {
    const newSurvey = pilotLabService.submitSurvey({
      userId: auth.userId,
      studentName: sanitizeInputString(data.studentName),
      orderingFrequency: data.orderingFrequency,
      friendsOrderingFrequency: data.friendsOrderingFrequency,
      coordinationProblems: data.coordinationProblems.map((p) => sanitizeInputString(p)),
      typicalBudgetRange: data.typicalBudgetRange,
      timeSpentChoosingMins: data.timeSpentChoosingMins,
      splittingDifficultyScore: data.splittingDifficultyScore,
      deliveryCoordinationDifficulty: data.deliveryCoordinationDifficulty,
      willingnessToReuse: data.willingnessToReuse,
      mostUsefulFeature: sanitizeInputString(data.mostUsefulFeature),
      leastUsefulFeature: sanitizeInputString(data.leastUsefulFeature),
      writtenSuggestions: data.writtenSuggestions ? sanitizeInputString(data.writtenSuggestions) : undefined,
      isSimulatedDemo,
    });
    return NextResponse.json({
      success: true,
      message: 'Student research survey recorded with informed consent.',
      surveyId: newSurvey.id,
    });
  } catch {
    return NextResponse.json({ error: 'Survey submission failed' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const auth = await getServerAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (rateLimited(`pilot-survey-get:${auth.userId}`, 30)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  const includeDemo = new URL(req.url).searchParams.get('includeDemo') === 'true';
  // Real aggregates are only visible to verified accounts; demo callers get
  // the explicitly-labelled simulated summary.
  const summary = pilotLabService.getSummary(isRealAuth(auth) ? includeDemo : true);
  return NextResponse.json({
    success: true,
    summary: isRealAuth(auth) ? summary : { ...summary, isDemoMode: true },
  });
}
