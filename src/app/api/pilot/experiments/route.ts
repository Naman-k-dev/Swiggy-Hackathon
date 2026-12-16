import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { pilotLabService } from '@/lib/pilot/pilot-lab-service';
import { sanitizeInputString } from '@/lib/security/circleguard';
import { getServerAuth, isRealAuth } from '@/lib/security/server-auth';
import { rateLimited } from '@/lib/security/rate-limit';

/**
 * Experiment observations are authenticated and licence-bounded: durations
 * and counts are finite-capped so a single malicious POST cannot poison
 * pilot aggregates with Infinity-scale values. Real records can only be
 * listed by verified accounts; demo callers see seeded simulated rows only.
 */
const ExperimentSchema = z.object({
  experimentType: z.enum(['whatsapp_baseline', 'campus_circles']),
  groupName: z.string().min(1).max(200),
  participantCount: z.number().int().min(2).max(20),
  restaurantChoiceDurationSec: z.number().finite().min(0).max(100_000),
  foodSelectionDurationSec: z.number().finite().min(0).max(100_000),
  coordinationIssuesCount: z.number().int().min(0).max(1000),
  completedDraftOrder: z.boolean(),
  satisfactionRating: z.number().int().min(1).max(5),
  notes: z.string().max(800).optional(),
  recordedBy: z.enum(['manual_researcher', 'automatic_telemetry']).default('automatic_telemetry'),
  isSimulatedDemo: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const auth = await getServerAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (rateLimited(`pilot-experiments:${auth.userId}`, 10)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid experiment payload' }, { status: 400 });
  }
  const parsed = ExperimentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid experiment payload' }, { status: 400 });
  }

  try {
    const data = parsed.data;
    const record = pilotLabService.recordExperiment({
      experimentType: data.experimentType,
      groupName: sanitizeInputString(data.groupName),
      participantCount: data.participantCount,
      restaurantChoiceDurationSec: data.restaurantChoiceDurationSec,
      foodSelectionDurationSec: data.foodSelectionDurationSec,
      coordinationIssuesCount: data.coordinationIssuesCount,
      completedDraftOrder: data.completedDraftOrder,
      satisfactionRating: data.satisfactionRating,
      notes: data.notes ? sanitizeInputString(data.notes) : undefined,
      recordedBy: data.recordedBy,
      isSimulatedDemo: Boolean(data.isSimulatedDemo) || auth.isDemo,
    });
    return NextResponse.json({
      success: true,
      message: 'Ordering experiment observation recorded.',
      experimentId: record.id,
    });
  } catch {
    return NextResponse.json({ error: 'Experiment recording failed' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const auth = await getServerAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (rateLimited(`pilot-experiments-get:${auth.userId}`, 30)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  const includeDemo = new URL(req.url).searchParams.get('includeDemo') === 'true';
  const list = isRealAuth(auth)
    ? pilotLabService.getExperiments(includeDemo)
    : pilotLabService.getExperiments(true).filter((e) => e.isSimulatedDemo);
  return NextResponse.json({
    success: true,
    count: list.length,
    experiments: list,
  });
}
