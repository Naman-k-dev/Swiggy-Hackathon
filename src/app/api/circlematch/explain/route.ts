import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { geminiService } from '@/lib/services/gemini-service';
import { getServerAuth } from '@/lib/security/server-auth';
import { rateLimited } from '@/lib/security/rate-limit';
import { sanitizeInputString } from '@/lib/security/circleguard';

const text = (max: number) => z.string().trim().min(1).max(max);
const money = z.number().finite().min(0).max(1_000_000);
const score = z.number().finite().min(0).max(100);

const GroupPlanSchema = z.object({
  action: z.literal('group_plan').optional(),
  restaurantName: text(200),
  planType: z.enum(['best_overall', 'budget_friendly', 'crowd_pleaser']),
  groupSatisfactionScore: score,
  totalRupees: money,
  memberPlans: z
    .array(
      z.object({
        userName: text(80),
        dietaryPref: z.string().trim().min(1).max(20),
        budgetRupees: money,
        dishName: text(200),
        dishPriceRupees: money,
        matchReason: z.string().trim().max(300),
      })
    )
    .min(1)
    .max(30),
});

const VoteDecisionSchema = z.object({
  action: z.literal('vote_decision'),
  winningRestaurantName: text(200),
  voteCount: z.number().int().min(0).max(100_000),
  totalVotes: z.number().int().min(0).max(100_000),
  groupCompatibilityScore: score,
  subtotalRupees: money,
  dietaryNotes: z.string().trim().max(500),
  isTieBreak: z.boolean(),
  tieBreakReason: z.string().trim().max(500).optional(),
});

const OrderRescueSchema = z.object({
  action: z.literal('order_rescue'),
  issueType: z.enum(['dish_unavailable', 'budget_exceeded', 'dietary_conflict', 'member_selection_change']),
  restaurantName: text(200),
  affectedStudentName: text(80),
  dietaryPref: z.string().trim().min(1).max(20),
  originalDishName: text(200),
  replacementDishName: text(200),
  priceDiffRupees: z.number().finite().min(-1_000_000).max(1_000_000),
  safetyNote: z.string().trim().min(1).max(500),
});

const RequestUnionSchema = z.discriminatedUnion('action', [
  VoteDecisionSchema,
  OrderRescueSchema,
]);

function clean(s: string): string {
  return sanitizeInputString(s);
}

/**
 * GET: Safe server-side health check verifying Gemini authentication.
 * Never throws: SDK failures surface as structured {status:'fallback'}.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await getServerAuth(req);
    if (!auth) {
      return NextResponse.json({ status: 'fallback', authenticated: false, message: 'Not authenticated' }, { status: 401 });
    }
    if (rateLimited(`gemini-health:${auth.userId}`, 30)) {
      return NextResponse.json({ status: 'fallback', authenticated: false, message: 'Too many requests' }, { status: 429 });
    }
    const result = await geminiService.testAuthentication();
    return NextResponse.json({
      status: result.authenticated ? 'ready' : 'fallback',
      authenticated: result.authenticated,
      modelUsed: result.modelUsed,
      message: result.message,
      code: result.errorCode,
    });
  } catch {
    return NextResponse.json({ status: 'fallback', authenticated: false, message: 'Gemini health check unavailable' });
  }
}

/**
 * POST: Handles contextual explanations for Group Plans, CircleVote, and Order Rescue.
 * All free-text fields are sanitized before prompt construction (prompt-injection
 * defense), numbers are finite/bounded, and the endpoint is rate-limited.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await getServerAuth(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (rateLimited(`gemini-explain:${auth.userId}`, 20)) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const json = await req.json().catch(() => null);
    if (!json || typeof json !== 'object') {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    if ((json as { action?: unknown }).action === 'vote_decision' || (json as { action?: unknown }).action === 'order_rescue') {
      const parsed = RequestUnionSchema.safeParse(json);
      if (!parsed.success) {
        return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
      }

      if (parsed.data.action === 'vote_decision') {
        const raw = parsed.data;
        const d = {
          ...raw,
          winningRestaurantName: clean(raw.winningRestaurantName),
          dietaryNotes: clean(raw.dietaryNotes),
          tieBreakReason: raw.tieBreakReason ? clean(raw.tieBreakReason) : undefined,
        };
        const geminiResult = await geminiService.generateVoteExplanation(d);
        if (geminiResult.success && geminiResult.explanation) {
          return NextResponse.json({
            explanation: geminiResult.explanation,
            provider: 'gemini',
            modelUsed: geminiResult.modelUsed,
          });
        }
        const fallbackText = d.isTieBreak && d.tieBreakReason
          ? `Democratic Decision: ${d.winningRestaurantName} emerged victorious with ${d.voteCount} votes. ${d.tieBreakReason} ${d.dietaryNotes}`
          : `${d.winningRestaurantName} won the circle vote with ${d.voteCount} of ${d.totalVotes} votes. It satisfies group preferences with ${d.groupCompatibilityScore}% compatibility at ₹${d.subtotalRupees} subtotal.`;
        return NextResponse.json({
          explanation: fallbackText,
          provider: 'deterministic',
          diagnostics: geminiResult.error ? { code: geminiResult.errorCode } : undefined,
        });
      }

      if (parsed.data.action === 'order_rescue') {
        const raw = parsed.data;
        const d = {
          ...raw,
          restaurantName: clean(raw.restaurantName),
          affectedStudentName: clean(raw.affectedStudentName),
          originalDishName: clean(raw.originalDishName),
          replacementDishName: clean(raw.replacementDishName),
          safetyNote: clean(raw.safetyNote),
        };
        const geminiResult = await geminiService.generateRescueExplanation(d);
        if (geminiResult.success && geminiResult.explanation) {
          return NextResponse.json({
            explanation: geminiResult.explanation,
            provider: 'gemini',
            modelUsed: geminiResult.modelUsed,
          });
        }
        const diffText = d.priceDiffRupees === 0
          ? 'at the exact same price'
          : d.priceDiffRupees > 0
          ? `for an additional ₹${d.priceDiffRupees}`
          : `saving ₹${Math.abs(d.priceDiffRupees)}`;
        const fallbackText = `Order Rescued: "${d.replacementDishName}" replaces "${d.originalDishName}" from ${d.restaurantName} ${diffText}. ${d.safetyNote} Keeps delivery unified for the circle.`;
        return NextResponse.json({
          explanation: fallbackText,
          provider: 'deterministic',
          diagnostics: geminiResult.error ? { code: geminiResult.errorCode } : undefined,
        });
      }
    }

    const parsed = GroupPlanSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    const raw = parsed.data;
    const data = {
      ...raw,
      restaurantName: clean(raw.restaurantName),
      memberPlans: raw.memberPlans.map((m) => ({
        ...m,
        userName: clean(m.userName),
        dishName: clean(m.dishName),
        matchReason: clean(m.matchReason),
      })),
    };
    const { restaurantName, planType, groupSatisfactionScore, totalRupees, memberPlans } = data;

    const geminiResult = await geminiService.generateGroupExplanation({
      restaurantName,
      planType,
      groupSatisfactionScore,
      totalRupees,
      memberPlans,
    });

    if (geminiResult.success && geminiResult.explanation) {
      return NextResponse.json({
        explanation: geminiResult.explanation,
        provider: 'gemini',
        modelUsed: geminiResult.modelUsed,
      });
    }

    const vegStudents = memberPlans.filter((m) => m.dietaryPref === 'VEG');
    const vegText =
      vegStudents.length > 0
        ? `Strict vegetarian boundaries for ${vegStudents.map((v) => v.userName).join(', ')} are 100% preserved.`
        : 'All dietary choices are fully satisfied.';

    let fallbackText = '';
    if (planType === 'best_overall') {
      fallbackText = `${restaurantName} achieves a standout ${groupSatisfactionScore}% group satisfaction. ${vegText} Every student's dish stays within pocket-friendly limits, coming to an overall ₹${totalRupees} group total.`;
    } else if (planType === 'budget_friendly') {
      fallbackText = `At just ₹${totalRupees} for the entire circle, ${restaurantName} is the most economical choice. ${vegText} Each student gets a filling portion without stretching their allowance.`;
    } else {
      fallbackText = `${restaurantName} delivers maximum fairness across the squad. No single member is forced to compromise on taste or budget, giving everyone an equitable ${groupSatisfactionScore}% satisfaction rating.`;
    }

    return NextResponse.json({
      explanation: fallbackText,
      provider: 'deterministic',
      diagnostics: geminiResult.error ? { code: geminiResult.errorCode } : undefined,
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
