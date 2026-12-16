import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerAuth } from '@/lib/security/server-auth';
import { sanitizeInputString, generateSecurityAuditLog } from '@/lib/security/circleguard';
import { rateLimited } from '@/lib/security/rate-limit';

const PreferencesSchema = z.object({
  isDiscoveryEnabled: z.boolean().optional(),
  preferredMealWindow: z.enum(['Lunch', 'Dinner', 'Both', 'LateNight']).optional(),
  budgetMinPaise: z.number().int().min(0).max(10_000_000).optional(),
  budgetMaxPaise: z.number().int().min(0).max(10_000_000).optional(),
  cuisineInterests: z.array(z.string().min(1).max(60)).max(20).optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await getServerAuth(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (rateLimited(`buddymatch-pref:${auth.userId}`, 30)) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    const parsed = PreferencesSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid preferences payload' }, { status: 400 });
    }

    const data = parsed.data;
    if (
      data.budgetMinPaise !== undefined &&
      data.budgetMaxPaise !== undefined &&
      data.budgetMinPaise > data.budgetMaxPaise
    ) {
      return NextResponse.json({ error: 'budgetMinPaise must not exceed budgetMaxPaise' }, { status: 400 });
    }

    const sanitizedInterests = (data.cuisineInterests ?? [])
      .map((c) => sanitizeInputString(c))
      .filter(Boolean)
      .slice(0, 20);

    generateSecurityAuditLog({
      userId: auth.userId,
      action: 'update_buddymatch_preferences',
      resourceType: 'buddy_match_preferences',
      resourceId: auth.userId,
      severity: 'info',
      metadata: {
        isDiscoveryEnabled: data.isDiscoveryEnabled,
        preferredMealWindow: data.preferredMealWindow,
        budgetMinPaise: data.budgetMinPaise,
        budgetMaxPaise: data.budgetMaxPaise,
        cuisineInterests: sanitizedInterests,
      },
    });

    return NextResponse.json({
      success: true,
      message: 'BuddyMatch preferences updated successfully',
      data: {
        userId: auth.userId,
        isDiscoveryEnabled: data.isDiscoveryEnabled ?? null,
        preferredMealWindow: data.preferredMealWindow ?? null,
        budgetMinPaise: data.budgetMinPaise ?? null,
        budgetMaxPaise: data.budgetMaxPaise ?? null,
        cuisineInterests: sanitizedInterests,
        updatedAt: new Date().toISOString(),
      },
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
