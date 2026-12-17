import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { restaurantService } from '@/lib/services/restaurant-service';
import { geminiService } from '@/lib/services/gemini-service';
import { getBestBasketOptions } from '@/lib/phase10/best-basket-engine';
import { findGroupMatches } from '@/lib/circlematch/group-matcher';
import { generateWeeklyPlanDeterministic } from '@/lib/phase10/weekly-planner-engine';
import { findCommonWindows } from '@/lib/phase10/timetable-engine';
import { getWalletSummary } from '@/lib/phase10/wallet-engine';
import {
  parseBudgetIntent,
  detectLanguage,
  sanitizeForPrompt,
  proposeAction,
  validateToolCall,
  CopilotToolName,
} from '@/lib/phase10/copilot-tools';
import { MemberMealPreference } from '@/types/circlematch';
import { getServerAuth, clientIp } from '@/lib/security/server-auth';
import { rateLimitedAsync } from '@/lib/security/rate-limit';
import { fetchCloudWallet, fetchCloudTimetable, isUuid } from '@/lib/supabase/cloud-sync';
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client';
import { INITIAL_CIRCLES, DEMO_PERSONAS } from '@/lib/data/mock-seed';
import type { StudentProfile } from '@/types';

const MessageSchema = z.object({
  message: z.string().min(1).max(2000),
  veg_only: z.boolean().optional(),
  members_count: z.number().int().min(1).max(20).optional(),
  circle_id: z.string().min(1).max(120).optional(),
  tool: CopilotToolName.optional(),
  args: z.record(z.string(), z.unknown()).optional(),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(500) }).strict()).max(6).optional(),
});

const ConfirmSchema = z.object({
  proposal_id: z.string().min(1).max(120),
  decision: z.enum(['confirmed', 'dismissed']),
  tool: CopilotToolName,
  payload: z.record(z.string(), z.unknown()).optional(),
}).strict();

function buildMembers(count: number, vegOnly: boolean, totalBudgetPaise?: number): MemberMealPreference[] {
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

function inferToolFromMessage(msg: string, explicitTool?: CopilotToolName): CopilotToolName {
  if (explicitTool) return explicitTool;
  const t = msg.toLowerCase();
  if (/\b(my circles?|which circles?|circle list)\b/.test(t)) return 'getMyCircles';
  if (/\b(my budget|wallet|spent|remaining budget|kharcha)\b/.test(t)) return 'getMyBudgetSummary';
  if (/\b(weekly plan|meal plan|7[- ]day|hafta|week plan)\b/.test(t)) return 'generateWeeklyPlan';
  if (/\b(menu of|show menu|dishes at|items in)\b/.test(t)) return 'getRestaurantMenu';
  if (/\b(search|find restaurant|restaurants near|show restaurants)\b/.test(t)) return 'searchAvailableRestaurants';
  if (/\b(free time|timetable|meal window|when are we free|slot)\b/.test(t)) return 'suggestMealWindows';
  if (/\b(active session|active cart|current order|cart status)\b/.test(t)) return 'getActiveOrderingSession';
  if (/\b(circlematch|group match)\b/.test(t)) return 'calculateGroupMealMatch';
  return 'compareFeasibleBaskets';
}

export async function POST(req: NextRequest) {
  const auth = await getServerAuth(req);
  if (!auth) {
    return NextResponse.json(
      { reply: 'Please sign in (or enable a demo persona) to use Campus Copilot.', provider: 'deterministic' },
      { status: 401 }
    );
  }
  if (
    (await rateLimitedAsync(`copilot:${auth.userId}`, 20)) ||
    (await rateLimitedAsync(`copilot-ip:${clientIp(req)}`, 60))
  ) {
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

  const { message, members_count, circle_id, tool: explicitTool, args: explicitArgs } = parsed.data;
  const clean = sanitizeForPrompt(message);
  const language = detectLanguage(clean);
  const intent = parseBudgetIntent(clean);
  const vegOnly = intent.vegOnly || Boolean(parsed.data.veg_only);
  const groupSize = members_count ?? intent.groupSize ?? 1;
  const totalBudgetPaise = intent.totalBudgetPaise;
  const selectedTool = inferToolFromMessage(clean, explicitTool);

  // Build validated args for the selected allowlisted tool
  const rawArgs: Record<string, unknown> = explicitArgs ?? (
    selectedTool === 'getMyBudgetSummary' ? { user_id: auth.userId }
    : selectedTool === 'searchAvailableRestaurants' ? { query: clean.slice(0, 80), veg_only: vegOnly, ...(totalBudgetPaise ? { max_price_paise: totalBudgetPaise } : {}) }
    : selectedTool === 'getRestaurantMenu' ? { restaurant_id: 'rest-1' }
    : selectedTool === 'getActiveOrderingSession' ? (circle_id ? { circle_id } : {})
    : selectedTool === 'suggestMealWindows' ? { members_count: groupSize }
    : selectedTool === 'generateWeeklyPlan' ? { weekly_budget_paise: totalBudgetPaise || 180000, veg_only: vegOnly }
    : selectedTool === 'getMyCircles' ? {}
    : { members_count: groupSize, ...(totalBudgetPaise ? { total_budget_paise: totalBudgetPaise } : {}), veg_only: vegOnly }
  );

  const toolCheck = validateToolCall(selectedTool, rawArgs);
  if (!toolCheck.ok) {
    return NextResponse.json(
      { reply: 'That request could not be validated. Please rephrase with valid parameters.', provider: 'deterministic', language },
      { status: 400 }
    );
  }

  try {
    const restaurants = await restaurantService.getRestaurants(auth.isDemo ? 'demo' : undefined);
    let groundedData: Record<string, unknown> = {};
    let deterministicFallback = '';
    let proposal: ReturnType<typeof proposeAction> | undefined;
    let optionsPayload: Array<Record<string, unknown>> = [];

    if (toolCheck.tool === 'getMyCircles') {
      if (!auth.isDemo && isSupabaseConfigured && supabase && isUuid(auth.userId)) {
        const { data } = await supabase
          .from('circle_members')
          .select('circle_id, role, circles(id, name, campus_name, meal_type)')
          .eq('user_id', auth.userId);
        const circles = ((data || []) as Array<{ circles: unknown }>).map((r) => r.circles).filter(Boolean);
        groundedData = { count: circles.length, circles };
        deterministicFallback = circles.length > 0
          ? `You are a member of ${circles.length} Circle(s). Open the Circles tab to view or start a meal session.`
          : 'You have not joined any Circles yet. Create or join a Circle to coordinate group meals.';
      } else {
        const circles = INITIAL_CIRCLES.map((c) => ({ id: c.id, name: c.name, type: c.type }));
        groundedData = { mode: 'demo', count: circles.length, circles };
        deterministicFallback = `Demo Circles available (${circles.length}): ${circles.map((c) => c.name).join(', ')}.`;
      }
    } else if (toolCheck.tool === 'getMyBudgetSummary') {
      if (!auth.isDemo && isUuid(auth.userId)) {
        const wallet = await fetchCloudWallet(auth.userId);
        const cfg = wallet.config || {
          user_id: auth.userId,
          weekly_budget_paise: 120000,
          monthly_budget_paise: 400000,
          warning_threshold_pct: 80,
          updated_at: new Date().toISOString(),
        };
        const summary = getWalletSummary(wallet.expenses.filter((e) => !e.is_refunded), cfg);
        groundedData = {
          monthly_budget_rupees: Math.round(cfg.monthly_budget_paise / 100),
          spent_rupees: Math.round(summary.totalSpentPaise / 100),
          remaining_rupees: Math.round(summary.remainingPaise / 100),
          daily_safe_limit_rupees: Math.round(summary.recommendedDailyLimitPaise / 100),
        };
        deterministicFallback = `Your monthly food budget is ₹${groundedData.monthly_budget_rupees}. Spent: ₹${groundedData.spent_rupees}, Remaining: ₹${groundedData.remaining_rupees}.`;
      } else {
        groundedData = { mode: 'demo', note: 'Open Profile → Campus Wallet to view or edit your personal budget tracker.' };
        deterministicFallback = 'Open Profile → Campus Wallet to view your personal budget tracker (demo mode).';
      }
    } else if (toolCheck.tool === 'searchAvailableRestaurants') {
      const q = String(toolCheck.args.query || '').toLowerCase();
      const filtered = restaurants.filter((r) => {
        if (vegOnly && !r.menu_categories.some((c) => c.items.some((i) => i.is_veg))) return false;
        if (!q || q.includes('restaurant')) return true;
        return r.name.toLowerCase().includes(q) || r.cuisine.some((t: string) => t.toLowerCase().includes(q));
      }).slice(0, 5);
      groundedData = {
        count: filtered.length,
        restaurants: filtered.map((r) => ({ id: r.id, name: r.name, cuisines: r.cuisine, rating: r.rating })),
      };
      deterministicFallback = filtered.length > 0
        ? `Found ${filtered.length} campus catalog restaurant(s): ${filtered.map((r) => `${r.name} (${r.rating}★)`).join(', ')}.`
        : 'No matching restaurants found in the current campus catalog.';
    } else if (toolCheck.tool === 'getRestaurantMenu') {
      const rid = String(toolCheck.args.restaurant_id);
      const rest = restaurants.find((r) => r.id === rid) || restaurants[0];
      const items = rest ? rest.menu_categories.flatMap((c) => c.items).slice(0, 8) : [];
      groundedData = {
        restaurant: rest?.name || 'Unknown',
        items: items.map((i) => ({ name: i.name, price_rupees: Math.round(i.price_paise / 100), is_veg: i.is_veg })),
      };
      deterministicFallback = rest
        ? `${rest.name} sample menu: ${items.map((i) => `${i.name} (₹${Math.round(i.price_paise / 100)})`).join(', ')}.`
        : 'Restaurant not found in catalog.';
    } else if (toolCheck.tool === 'suggestMealWindows') {
      const avails = !auth.isDemo && isUuid(auth.userId) ? await fetchCloudTimetable(auth.userId) : [];
      const windows = findCommonWindows({ [auth.userId]: avails }, 'Mon');
      groundedData = { saved_windows: avails.length, suggested: windows.slice(0, 3) };
      deterministicFallback = windows.length > 0
        ? `Suggested meal window: ${windows[0].label} (${windows[0].availableCount}/${windows[0].totalMembers} available).`
        : 'Add your free slots in Explore → Smart Timetable Sync to find common meal windows.';
    } else if (toolCheck.tool === 'generateWeeklyPlan') {
      const budgetPaise = Number(toolCheck.args.weekly_budget_paise || 180000);
      const mockProfile: StudentProfile = {
        ...DEMO_PERSONAS[0],
        id: auth.userId,
        dietary_pref: vegOnly ? 'VEG' : 'BOTH',
      };
      const planRes = generateWeeklyPlanDeterministic(mockProfile, restaurants, budgetPaise);
      groundedData = {
        feasible: Boolean(planRes.plan),
        total_rupees: planRes.plan ? Math.round(planRes.plan.total_estimated_paise / 100) : 0,
        meals_count: planRes.plan?.items.length || 0,
        reasons: planRes.infeasibleReasons,
      };
      deterministicFallback = planRes.plan
        ? `Generated a 7-day plan (${planRes.plan.items.length} meals) totaling ₹${Math.round(planRes.plan.total_estimated_paise / 100)} from the campus catalog.`
        : `Could not fit a 7-day plan in ₹${Math.round(budgetPaise / 100)}: ${planRes.infeasibleReasons.join('; ')}`;
      if (planRes.plan) {
        proposal = proposeAction('generateWeeklyPlan', 'Review generated 7-day meal plan in Explore', {
          weekly_budget_paise: budgetPaise,
          veg_only: vegOnly,
        });
      }
    } else if (toolCheck.tool === 'getActiveOrderingSession') {
      if (!auth.isDemo && isSupabaseConfigured && supabase && circle_id && isUuid(circle_id)) {
        const { data } = await supabase
          .from('ordering_sessions')
          .select('id, status, restaurant_id, cutoff_time')
          .eq('circle_id', circle_id)
          .in('status', ['open', 'voting', 'locked'])
          .limit(1)
          .maybeSingle();
        const sessionRow = data as { id: string; status: string; restaurant_id: string; cutoff_time: string } | null;
        groundedData = { session: sessionRow };
        deterministicFallback = sessionRow
          ? `Active ordering session (${sessionRow.status}) with cutoff at ${new Date(sessionRow.cutoff_time).toLocaleTimeString()}.`
          : 'No active ordering session found for this Circle.';
      } else {
        groundedData = { note: 'Open your Circle page to view the live shared cart and cutoff timer.' };
        deterministicFallback = 'Open your Circle page to view the active shared cart and cutoff timer.';
      }
    } else if (toolCheck.tool === 'calculateGroupMealMatch') {
      const members = buildMembers(groupSize, vegOnly, totalBudgetPaise);
      const matchRes = findGroupMatches(members, restaurants);
      const top = matchRes.recommendations[0];
      groundedData = {
        feasible_count: matchRes.recommendations.length,
        top_plan: top
          ? { restaurant: top.restaurantName, total_rupees: Math.round(top.estimatedTotalPaise / 100), score: top.groupSatisfactionScore }
          : null,
      };
      deterministicFallback = top
        ? `Top CircleMatch option: ${top.restaurantName} (~₹${Math.round(top.estimatedTotalPaise / 100)}, ${top.groupSatisfactionScore}% match).`
        : 'No CircleMatch plan fit those constraints.';
    } else {
      // compareFeasibleBaskets
      const members = buildMembers(groupSize, vegOnly, totalBudgetPaise);
      const { options, infeasibleReasons, evaluatedCount, feasibleCount } =
        getBestBasketOptions(members, restaurants, totalBudgetPaise);

      if (options.length === 0) {
        const sampleReasons = infeasibleReasons.slice(0, 3).map((r) => `${r.restaurantName}: ${r.reasons.join('; ')}`).join('\n');
        const langHint =
          language === 'hi'
            ? 'इस बजट में कोई उपयुक्त विकल्प नहीं मिला। कृपया बजट बढ़ाएँ या vegetarian विकल्प आज़माएँ।'
            : language === 'hinglish'
              ? 'Is budget mein koi suitable option nahi mila. Budget thoda badhao ya veg-only try karo.'
              : 'No feasible option fits that budget yet. Try raising the budget or loosening a constraint.';
        groundedData = { evaluatedCount, feasibleCount: 0, reasons: infeasibleReasons.slice(0, 3) };
        deterministicFallback = `${langHint}${sampleReasons ? `\n\nWhy some places were ruled out:\n${sampleReasons}` : ''}`;
      } else {
        const best = options[0];
        const per = best.total_paise / 100;
        const lines = best.member_breakdowns
          .map((m) => `• ${m.user_name}: ${m.dish_name} — ₹${(m.price_paise / 100).toFixed(0)}`)
          .join('\n');
        const totals = `Estimated total ~₹${per.toFixed(0)} (menu subtotal ₹${(best.total_subtotal_paise / 100).toFixed(0)}${
          best.delivery_fee_paise > 0 ? ` + delivery ₹${(best.delivery_fee_paise / 100).toFixed(0)}` : ''
        }). Satisfaction ${best.group_satisfaction_pct}% across ${evaluatedCount} restaurants (${feasibleCount} feasible).`;
        const langIntro =
          language === 'hi'
            ? 'आपके समूह के लिए सबसे अच्छा विकल्प —'
            : language === 'hinglish'
              ? `Tumhare group ke liye best option ${best.restaurant_name} hai:`
              : `Best match for your group is ${best.restaurant_name}:`;
        deterministicFallback =
          `${langIntro}\n${lines}\n${totals}\n` +
          `Prices are from the campus catalog (not live Swiggy prices). Nothing has been ordered — confirm in your Circle before checkout.`;

        groundedData = {
          evaluatedCount,
          feasibleCount,
          best_restaurant: best.restaurant_name,
          total_rupees: Math.round(best.total_paise / 100),
          satisfaction_pct: best.group_satisfaction_pct,
          items: best.member_breakdowns.map((m) => ({
            member: m.user_name,
            dish: m.dish_name,
            price_rupees: Math.round(m.price_paise / 100),
          })),
        };
        optionsPayload = options.slice(0, 3).map((o) => ({
          id: o.id,
          recommendation_type: o.recommendation_type,
          restaurant_name: o.restaurant_name,
          total_paise: o.total_paise,
          group_satisfaction_pct: o.group_satisfaction_pct,
        }));
        proposal = proposeAction(
          'compareFeasibleBaskets',
          `Review ${best.restaurant_name} basket (${options.length} option${options.length > 1 ? 's' : ''} compared)`,
          { restaurant_id: best.restaurant_id, groupSize, vegOnly }
        );
      }
    }

    const aiReply = await geminiService.generateCopilotResponse({
      userMessage: clean,
      language,
      toolName: toolCheck.tool,
      groundedData,
      deterministicFallback,
    });

    return NextResponse.json({
      reply: aiReply.explanation,
      provider: aiReply.provider,
      modelUsed: aiReply.modelUsed,
      toolUsed: toolCheck.tool,
      language,
      options: optionsPayload,
      ...(proposal ? { proposal } : {}),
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

export async function PATCH(req: NextRequest) {
  const auth = await getServerAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const parsed = ConfirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid confirmation payload' }, { status: 400 });
  }

  // Revalidate tool allowlist; never auto-place real orders or bypass Circle ownership.
  return NextResponse.json({
    ok: true,
    proposal_id: parsed.data.proposal_id,
    status: parsed.data.decision,
    tool: parsed.data.tool,
    note:
      parsed.data.decision === 'confirmed'
        ? 'Proposal confirmed for review in your Circle UI. No real payment or Swiggy order was placed.'
        : 'Proposal dismissed.',
  });
}

export async function GET(req: NextRequest) {
  const auth = await getServerAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (await rateLimitedAsync(`copilot-get:${auth.userId}`, 30)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  return NextResponse.json({
    status: 'ready',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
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
    note: 'All 9 read-only tools execute server-side after Zod validation. State-changing actions return an unapplied proposal requiring explicit user confirmation.',
  });
}
