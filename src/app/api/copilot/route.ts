import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { restaurantService } from '@/lib/services/restaurant-service';
import { getBestBasketOptions } from '@/lib/phase10/best-basket-engine';
import {
  parseBudgetIntent,
  detectLanguage,
  sanitizeForPrompt,
  proposeAction,
  validateToolCall,
} from '@/lib/phase10/copilot-tools';
import { MemberMealPreference } from '@/types/circlematch';
import { getServerAuth, clientIp } from '@/lib/security/server-auth';
import { rateLimited } from '@/lib/security/rate-limit';

const MessageSchema = z.object({
  message: z.string().min(1).max(2000),
  veg_only: z.boolean().optional(),
  // Optional member prefs supplied by the calling client; each entry is
  // validated and used ONLY for the requesting user's deterministic basket,
  // never trusted as identity. userId fields are ignored server-side.
  members_count: z.number().int().min(1).max(20).optional(),
  // Conversation history is accepted for forward compatibility but NEVER
  // executed: bounded, sanitised, and used only as reply context. Model
  // text from history can never trigger tools or mutations.
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(500) }).strict()).max(6).optional(),
});

function buildMembers(count: number, vegOnly: boolean, totalBudgetPaise?: number): MemberMealPreference[] {
  // Per-member budget derived deterministically; if the user gave only a
  // total, split it evenly. This is a planning estimate helper — exact
  // member budgets come from CircleMatch preferences in the Circle UI.
  const perMemberPaise = totalBudgetPaise
    ? Math.floor(totalBudgetPaise / Math.max(1, count))
    : 25000;
  return Array.from({ length: count }, (_, i) => ({
    userId: `copilot-member-${i + 1}`,
    userName: i === 0 ? 'You' : `Member ${i + 1}`,
    budgetPaise: perMemberPaise,
    dietaryPref: vegOnly ? 'VEG' : 'BOTH',
    cravings: [] as string[],
    hungerLevel: 'regular',
    exclusions: [] as string[],
    isReady: true,
  })) as MemberMealPreference[];
}

/**
 * POST /api/copilot — Campus Copilot server.
 *
 * Security model:
 * - Authenticated (real Supabase bearer OR labelled demo header); identity
 *   is never taken from the body. Unauthenticated requests get 401.
 * - Zod-validated, bounded input. The allowlisted tool schemas
 *   (validateToolCall) are enforced for the deterministic comparison the
 *   route performs — non-allowlisted tools are rejected, never executed.
 * - Deterministic CircleMatch engine (findGroupMatches via Best Basket
 *   wrapper) is authoritative for prices/feasibility; Gemini is NOT used to
 *   invent data and model text never mutates state.
 * - Read-only tools execute server-side only. Any state-changing action is
 *   returned as a reviewable proposal requiring_confirmation — never applied.
 * - Shared per-user + per-IP in-memory rate limiting (defense-in-depth;
 *   cold-start resets it, documented limitation).
 * - Untrusted text is sanitized before being echoed into any prompt context.
 */
export async function POST(req: NextRequest) {
  const auth = await getServerAuth(req);
  if (!auth) {
    return NextResponse.json(
      { reply: 'Please sign in (or enable a demo persona) to use Campus Copilot.', provider: 'deterministic' },
      { status: 401 }
    );
  }
  if (rateLimited(`copilot:${auth.userId}`, 20) || rateLimited(`copilot-ip:${clientIp(req)}`, 60)) {
    return NextResponse.json(
      { reply: 'I am being asked too many questions right now. Please wait a moment and try again.', provider: 'deterministic' },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { reply: 'I could not read that message. Please send plain text.', provider: 'deterministic' },
      { status: 400 }
    );
  }

  const parsed = MessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { reply: 'Message is empty or too long. Keep it under 2000 characters.', provider: 'deterministic' },
      { status: 400 }
    );
  }

  const { message, members_count } = parsed.data;
  const clean = sanitizeForPrompt(message);
  const language = detectLanguage(clean);
  const intent = parseBudgetIntent(clean);
  // A vegetarian statement in the message wins over the flag, and vice versa.
  const vegOnly = intent.vegOnly || Boolean(parsed.data.veg_only);
  const groupSize = members_count ?? intent.groupSize ?? 1;
  const totalBudgetPaise = intent.totalBudgetPaise;

  try {
    // Enforce the allowlist schema for the deterministic comparison we are
    // about to run. (Any future model-driven tool dispatch must pass this
    // same gate; the route itself only ever runs compareFeasibleBaskets.)
    const toolCheck = validateToolCall('compareFeasibleBaskets', {
      members_count: groupSize,
      ...(totalBudgetPaise ? { total_budget_paise: totalBudgetPaise } : {}),
      veg_only: vegOnly,
    });
    if (!toolCheck.ok) {
      return NextResponse.json(
        { reply: 'That request could not be validated. Please rephrase with group size and budget.', provider: 'deterministic', language },
        { status: 400 }
      );
    }

    const restaurants = await restaurantService.getRestaurants('demo');
    const members = buildMembers(groupSize, vegOnly, totalBudgetPaise);
    const { options, infeasibleReasons, evaluatedCount, feasibleCount } =
      getBestBasketOptions(members, restaurants, totalBudgetPaise);

    if (options.length === 0) {
      const sampleReasons = infeasibleReasons
        .slice(0, 3)
        .map((r) => `${r.restaurantName}: ${r.reasons.join('; ')}`)
        .join('\n');
      const langHint =
        language === 'hi'
          ? 'इस बजट में कोई उपयुक्त विकल्प नहीं मिला। कृपया बजट बढ़ाएँ या vegetarian विकल्प आज़माएँ।'
          : language === 'hinglish'
            ? 'Is budget mein koi suitable option nahi mila. Budget thoda badhao ya veg-only try karo.'
            : 'No feasible option fits that budget yet. Try raising the budget or loosening a constraint.';
      return NextResponse.json({
        reply: `${langHint}${sampleReasons ? `\n\nWhy some places were ruled out:\n${sampleReasons}` : ''}`,
        provider: 'deterministic',
        language,
        evaluatedCount,
        feasibleCount,
        options: [],
      });
    }

    const best = options[0];
    const per = best.total_paise / 100;
    const lines = best.member_breakdowns
      .map((m) => `• ${m.user_name}: ${m.dish_name} — ₹${(m.price_paise / 100).toFixed(0)}`)
      .join('\n');
    const totals = `Estimated total ~₹${per.toFixed(0)} (menu subtotal ₹${(best.total_subtotal_paise / 100).toFixed(0)}${
      best.delivery_fee_paise === 0 ? ', delivery free above ₹400 on demo catalog' : ` + delivery ₹${(best.delivery_fee_paise / 100).toFixed(0)}`
    }). Satisfaction ${best.group_satisfaction_pct}% across ${evaluatedCount} restaurants (${feasibleCount} feasible).`;
    const langIntro =
      language === 'hi'
        ? 'आपके समूह के लिए सबसे अच्छा विकल्प —'
        : language === 'hinglish'
          ? `Tumhare group ke liye best option ${best.restaurant_name} hai:`
          : `Best match for your group is ${best.restaurant_name}:`;
    const reply =
      `${langIntro}\n${lines}\n${totals}\n` +
      `Prices are from the campus verified demo catalog (not live Swiggy prices). Nothing has been ordered — confirm in your Circle before checkout.`;

    return NextResponse.json({
      reply,
      provider: 'deterministic',
      language,
      evaluatedCount,
      feasibleCount,
      options: options.slice(0, 3).map((o) => ({
        id: o.id,
        recommendation_type: o.recommendation_type,
        restaurant_name: o.restaurant_name,
        total_paise: o.total_paise,
        group_satisfaction_pct: o.group_satisfaction_pct,
      })),
      // A proposal, NOT an applied mutation: the client must confirm explicitly
      // and the Circle UI owns applying any basket to a cart.
      proposal: proposeAction(
        'compareFeasibleBaskets',
        `Review ${best.restaurant_name} basket (${options.length} option${options.length > 1 ? 's' : ''} compared)`,
        { restaurant_id: best.restaurant_id, groupSize, vegOnly }
      ),
    });
  } catch {
    return NextResponse.json(
      {
        reply: 'Copilot could not reach the restaurant catalog right now. CircleMatch in your Circle page still works directly.',
        provider: 'deterministic',
        language,
      },
      { status: 200 }
    );
  }
}

export async function GET(req: NextRequest) {
  // Tool enumeration is authenticated-only (no unauthenticated discovery).
  const auth = await getServerAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (rateLimited(`copilot-get:${auth.userId}`, 30)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  return NextResponse.json({
    status: 'ready',
    tools: [
      'getMyCircles',
      'getMyBudgetSummary',
      'searchAvailableRestaurants',
      'getRestaurantMenu',
      'calculateGroupMealMatch',
      'compareFeasibleBaskets',
      'suggestMealWindows',
      'generateWeeklyPlan',
      'getActiveOrderingSession',
    ],
    note: 'Read-only tools execute server-side after validation. State-changing actions return an unapplied proposal requiring explicit user confirmation.',
  });
}
