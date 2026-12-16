import { NextRequest, NextResponse } from 'next/server';
import { pilotLabService } from '@/lib/pilot/pilot-lab-service';
import { getServerAuth, isRealAuth } from '@/lib/security/server-auth';
import { rateLimited } from '@/lib/security/rate-limit';

/**
 * GET /api/pilot/export
 *
 * SECURITY: exporting real consented research data now REQUIRES a verified
 * real (non-demo) Supabase session. Demo callers may only export the
 * explicitly-simulated demo dataset (`?includeDemo=true`), which contains
 * zero real records. Unauthenticated requests are rejected outright.
 */
export async function GET(req: NextRequest) {
  const auth = await getServerAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (rateLimited(`pilot-export:${auth.userId}`, 10)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const { searchParams } = new URL(req.url);
  const includeDemo = searchParams.get('includeDemo') === 'true';

  if (!isRealAuth(auth) && !includeDemo) {
    return NextResponse.json(
      { error: 'Real pilot data export requires a verified account. Demo mode can export only the simulated demo dataset.' },
      { status: 403 }
    );
  }

  try {
    const csvData = pilotLabService.exportResearchDataCSV(includeDemo);
    const filename = includeDemo
      ? 'swiggy_campus_pilot_research_demo_simulated.csv'
      : 'swiggy_campus_pilot_research_real_consented.csv';

    return new NextResponse(csvData, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Export failed' }, { status: 500 });
  }
}
