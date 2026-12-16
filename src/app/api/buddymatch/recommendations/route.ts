import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerAuth } from '@/lib/security/server-auth';
import { rateLimited } from '@/lib/security/rate-limit';
import { calculateBuddyMatchCompatibility, StudentPreferences, CircleCandidate } from '@/lib/buddymatch/buddymatch-engine';

const MEAL_WINDOWS = ['Lunch', 'Dinner', 'Both', 'LateNight'] as const;
type MealWindow = (typeof MEAL_WINDOWS)[number];

const QuerySchema = z.object({
  college: z.string().min(1).max(120).default('PW Institute of Innovation Noida'),
  mealWindow: z.enum(MEAL_WINDOWS).default('Lunch'),
  minPaise: z.coerce.number().int().min(0).max(10_000_000).default(15000),
  maxPaise: z.coerce.number().int().min(0).max(10_000_000).default(35000),
});

export async function GET(request: Request) {
  try {
    const auth = await getServerAuth(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (rateLimited(`buddymatch-rec:${auth.userId}`, 60)) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const { searchParams } = new URL(request.url);
    const parsed = QuerySchema.safeParse({
      college: searchParams.get('college') ?? undefined,
      mealWindow: searchParams.get('mealWindow') ?? undefined,
      minPaise: searchParams.get('minPaise') ?? undefined,
      maxPaise: searchParams.get('maxPaise') ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid query parameters' }, { status: 400 });
    }

    const { college, mealWindow, minPaise, maxPaise } = parsed.data;
    if (minPaise > maxPaise) {
      return NextResponse.json({ error: 'minPaise must not exceed maxPaise' }, { status: 400 });
    }

    const student: StudentPreferences = {
      userId: auth.userId,
      college,
      preferredMealWindow: mealWindow as MealWindow,
      preferredDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      budgetMinPaise: minPaise,
      budgetMaxPaise: maxPaise,
      cuisineInterests: ['Biryani', 'Pizza', 'North Indian', 'Burgers'],
      dietaryPref: 'BOTH',
    };

    const mockCircles: CircleCandidate[] = [
      {
        circleId: 'circle-cse-lunch',
        name: 'CSE 3rd Year Lunch Squad',
        college: 'PW Institute of Innovation Noida',
        mealWindow: 'Lunch',
        budgetMinPaise: 18000,
        budgetMaxPaise: 30000,
        cuisineTags: ['Biryani', 'North Indian', 'Rolls'],
        memberCount: 6,
        maxCapacity: 10,
        isDiscoverable: true,
      },
      {
        circleId: 'circle-hostel-night',
        name: 'Hostel Block B Night Owls',
        college: 'PW Institute of Innovation Noida',
        mealWindow: 'LateNight',
        budgetMinPaise: 20000,
        budgetMaxPaise: 40000,
        cuisineTags: ['Pizza', 'Burgers', 'Momos'],
        memberCount: 8,
        maxCapacity: 12,
        isDiscoverable: true,
      },
      {
        circleId: 'circle-coding-club',
        name: 'Hackathon Coders Diner',
        college: 'PW Institute of Innovation Noida',
        mealWindow: 'Dinner',
        budgetMinPaise: 15000,
        budgetMaxPaise: 25000,
        cuisineTags: ['South Indian', 'Chinese', 'Fast Food'],
        memberCount: 4,
        maxCapacity: 8,
        isDiscoverable: true,
      },
      {
        circleId: 'circle-private-vip',
        name: 'Secret VIP Circle',
        college: 'PW Institute of Innovation Noida',
        mealWindow: 'Lunch',
        budgetMinPaise: 30000,
        budgetMaxPaise: 50000,
        cuisineTags: ['Continental'],
        memberCount: 3,
        maxCapacity: 5,
        isDiscoverable: false,
      },
    ];

    const recommendations = mockCircles
      .filter((c) => c.isDiscoverable)
      .map((c) => calculateBuddyMatchCompatibility(student, c))
      .filter((r) => r.isCompatible)
      .sort((a, b) => b.score - a.score);

    return NextResponse.json({
      success: true,
      count: recommendations.length,
      recommendations,
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
