import { supabase, isSupabaseConfigured } from '@/lib/supabase/client';
import {
  StudentProfile,
  Circle,
  CircleMember,
  OrderingSession,
  CartItem,
  DemoOrder,
  RecurringMealWindow,
  CircleVoteSession,
  CircleVoteOption,
  CircleVote,
  OrderRescueIssue,
} from '@/types';
import type {
  CampusPoolProposal,
  FoodBudgetConfig,
  FoodExpense,
  WeeklyMealPlan,
  RewardAchievement,
  TimetableAvailability,
  NutritionPreferences,
  CampusEventCatering,
} from '@/types/phase10';
import { REWARD_DEFINITIONS } from '@/lib/phase10/rewards-engine';

export type SupabaseSchemaStatus = 'checking' | 'ready' | 'migrations_missing' | 'disabled';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value?: string | null): boolean {
  return Boolean(value && UUID_REGEX.test(value));
}

export function isSchemaMissingError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code || '';
  const msg = (error.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === 'PGRST202' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

export function createCloudId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function checkCloudSchemaReadiness(): Promise<SupabaseSchemaStatus> {
  if (!isSupabaseConfigured || !supabase) return 'disabled';
  try {
    const [profilesRes, budgetsRes] = await Promise.all([
      supabase.from('profiles').select('id').limit(1),
      supabase.from('food_budgets').select('user_id').limit(1),
    ]);
    if (
      (profilesRes.error && isSchemaMissingError(profilesRes.error)) ||
      (budgetsRes.error && isSchemaMissingError(budgetsRes.error))
    ) {
      return 'migrations_missing';
    }
    return 'ready';
  } catch {
    return 'migrations_missing';
  }
}

export async function upsertCloudProfile(profile: StudentProfile): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !isUuid(profile.id)) return;
  try {
    await supabase.from('profiles').upsert({
      id: profile.id,
      full_name: profile.full_name,
      email: profile.email,
      avatar_url: profile.avatar_url || null,
      college: profile.college,
      academic_year: profile.academic_year || 'Student',
      dietary_pref: profile.dietary_pref || 'BOTH',
      preferred_budget: profile.preferred_budget || 250,
      is_demo_account: false,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // non-fatal fallback
  }
}

export async function fetchUserCloudState(userId: string): Promise<{
  schemaStatus: SupabaseSchemaStatus;
  profiles: Map<string, StudentProfile>;
  circles: Circle[];
  members: CircleMember[];
  sessions: OrderingSession[];
  cartItems: CartItem[];
  orders: DemoOrder[];
  mealWindows: RecurringMealWindow[];
  voteSessions: CircleVoteSession[];
  activeRescueIssue: OrderRescueIssue | null;
} | null> {
  if (!isSupabaseConfigured || !supabase || !isUuid(userId)) return null;

  const profilesMap = new Map<string, StudentProfile>();

  const { data: circlesData, error: circlesErr } = await supabase
    .from('circles')
    .select('*')
    .order('created_at', { ascending: false });

  if (circlesErr) {
    if (isSchemaMissingError(circlesErr)) {
      return {
        schemaStatus: 'migrations_missing',
        profiles: profilesMap,
        circles: [],
        members: [],
        sessions: [],
        cartItems: [],
        orders: [],
        mealWindows: [],
        voteSessions: [],
        activeRescueIssue: null,
      };
    }
    return null;
  }

  const circles: Circle[] = (circlesData || []) as Circle[];
  const circleIds = circles.map((c) => c.id);

  if (circleIds.length === 0) {
    return {
      schemaStatus: 'ready',
      profiles: profilesMap,
      circles: [],
      members: [],
      sessions: [],
      cartItems: [],
      orders: [],
      mealWindows: [],
      voteSessions: [],
      activeRescueIssue: null,
    };
  }

  const [
    membersRes,
    sessionsRes,
    cartRes,
    ordersRes,
    windowsRes,
    voteSessionsRes,
    rescueRes,
  ] = await Promise.all([
    supabase.from('circle_members').select('*').in('circle_id', circleIds),
    supabase.from('ordering_sessions').select('*').in('circle_id', circleIds).order('created_at', { ascending: false }),
    supabase.from('cart_items').select('*').in('circle_id', circleIds),
    supabase.from('demo_orders').select('*').in('circle_id', circleIds).order('created_at', { ascending: false }),
    supabase.from('recurring_meal_windows').select('*').in('circle_id', circleIds),
    supabase.from('circle_vote_sessions').select('*').in('circle_id', circleIds).order('created_at', { ascending: false }),
    supabase.from('order_rescue_events').select('*').in('circle_id', circleIds).eq('status', 'detected').order('created_at', { ascending: false }).limit(1),
  ]);

  const members: CircleMember[] = (membersRes.data || []) as CircleMember[];
  const memberIds = Array.from(new Set(members.map((m) => m.user_id)));

  if (memberIds.length > 0) {
    const { data: profilesData } = await supabase.from('profiles').select('*').in('id', memberIds);
    (profilesData || []).forEach((p) => {
      profilesMap.set(p.id, p as StudentProfile);
    });
  }

  const sessions: OrderingSession[] = (sessionsRes.data || []) as OrderingSession[];
  const cartItems: CartItem[] = (cartRes.data || []) as CartItem[];
  const orders: DemoOrder[] = (ordersRes.data || []) as DemoOrder[];
  const mealWindows: RecurringMealWindow[] = (!windowsRes.error && windowsRes.data ? windowsRes.data : []) as RecurringMealWindow[];

  const rawVoteSessions = (!voteSessionsRes.error && voteSessionsRes.data ? voteSessionsRes.data : []) as Array<Record<string, unknown>>;
  let voteSessions: CircleVoteSession[] = [];

  if (rawVoteSessions.length > 0) {
    const voteSessionIds = rawVoteSessions.map((v) => String(v.id));
    const [optsRes, votesRes] = await Promise.all([
      supabase.from('circle_vote_options').select('*').in('session_id', voteSessionIds),
      supabase.from('circle_votes').select('*').in('session_id', voteSessionIds),
    ]);

    const allOpts = (optsRes.data || []) as Array<CircleVoteOption & { session_id: string }>;
    const allVotes = (votesRes.data || []) as CircleVote[];

    voteSessions = rawVoteSessions.map((vs) => {
      const sid = String(vs.id);
      const sessionVotes = allVotes.filter((v) => v.session_id === sid);
      const votesMap: Record<string, CircleVote> = {};
      sessionVotes.forEach((v) => {
        votesMap[v.user_id] = v;
      });
      const options: CircleVoteOption[] = allOpts
        .filter((o) => o.session_id === sid)
        .map((o) => ({
          ...o,
          voter_user_ids: sessionVotes.filter((v) => v.option_id === o.id).map((v) => v.user_id),
        }));

      return {
        ...(vs as unknown as CircleVoteSession),
        options,
        votes: votesMap,
      };
    });
  }

  let activeRescueIssue: OrderRescueIssue | null = null;
  if (!rescueRes.error && rescueRes.data && rescueRes.data.length > 0) {
    const raw = rescueRes.data[0] as Record<string, unknown>;
    activeRescueIssue = {
      id: String(raw.id),
      session_id: String(raw.session_id),
      circle_id: String(raw.circle_id),
      user_id: String(raw.user_id),
      user_name: String(raw.user_name),
      scenario: raw.scenario as OrderRescueIssue['scenario'],
      original_dish_id: String(raw.original_dish_id),
      original_dish_name: String(raw.original_dish_name),
      original_price_paise: Number(raw.original_price_paise),
      reason: String(raw.reason),
      suggested_alternatives: (raw.suggested_alternatives || []) as OrderRescueIssue['suggested_alternatives'],
      created_at: String(raw.created_at),
      is_demo: false,
    };
  }

  return {
    schemaStatus: 'ready',
    profiles: profilesMap,
    circles,
    members,
    sessions,
    cartItems,
    orders,
    mealWindows,
    voteSessions,
    activeRescueIssue,
  };
}

export async function lookupCloudCircleByInvite(inviteCode: string): Promise<Circle | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase.rpc('lookup_circle_by_invite_code', {
      p_invite_code: inviteCode.trim().toUpperCase(),
    });
    if (error || !Array.isArray(data) || data.length === 0) return null;
    return data[0] as Circle;
  } catch {
    return null;
  }
}

export async function createCloudCircle(circle: Circle, adminMember: CircleMember): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase || !isUuid(circle.id) || !isUuid(circle.admin_id)) return false;
  try {
    const { error: cErr } = await supabase.from('circles').insert({
      id: circle.id,
      name: circle.name,
      type: circle.type,
      college: circle.college,
      description: circle.description,
      emoji: circle.emoji,
      banner_gradient: circle.banner_gradient,
      invite_code: circle.invite_code,
      preferred_budget: circle.preferred_budget,
      admin_id: circle.admin_id,
      created_at: circle.created_at,
    });
    if (cErr) return false;

    const { error: mErr } = await supabase.from('circle_members').insert({
      id: adminMember.id,
      circle_id: circle.id,
      user_id: adminMember.user_id,
      role: 'admin',
      joined_at: adminMember.joined_at,
    });
    return !mErr;
  } catch {
    return false;
  }
}

export async function joinCloudCircleByInvite(circleId: string, inviteCode: string): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase || !isUuid(circleId)) {
    return { ok: false, error: 'Cloud circle unavailable' };
  }
  try {
    const { error } = await supabase.rpc('join_circle_with_invite_code', {
      p_circle_id: circleId,
      p_invite_code: inviteCode,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Join failed' };
  }
}

export async function upsertCloudSession(session: OrderingSession): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !isUuid(session.id) || !isUuid(session.circle_id)) return;
  try {
    await supabase.from('ordering_sessions').upsert({
      id: session.id,
      circle_id: session.circle_id,
      created_by: session.created_by,
      restaurant_id: session.restaurant_id,
      restaurant_name: session.restaurant_name,
      restaurant_image: session.restaurant_image || null,
      status: session.status,
      cutoff_time: session.cutoff_time || null,
      delivery_location: session.delivery_location,
      pickup_note: session.pickup_note || null,
      ready_member_ids: (session.ready_member_ids || []).filter((id) => isUuid(id)),
      meal_type: session.meal_type || null,
      session_name: session.session_name || null,
      recurrence: session.recurrence || null,
      participations: session.participations || {},
      created_at: session.created_at,
      updated_at: session.updated_at || new Date().toISOString(),
    });
  } catch {
    // non-fatal fallback
  }
}

export async function upsertCloudCartItem(item: CartItem): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !isUuid(item.id) || !isUuid(item.session_id)) return;
  try {
    await supabase.from('cart_items').upsert({
      id: item.id,
      session_id: item.session_id,
      circle_id: item.circle_id,
      user_id: item.user_id,
      user_name: item.user_name,
      user_avatar: item.user_avatar || null,
      item_id: item.item_id,
      item_name: item.item_name,
      item_price_paise: item.item_price_paise,
      item_is_veg: item.item_is_veg,
      quantity: item.quantity,
      customization: item.customization || null,
      created_at: item.created_at,
      updated_at: item.updated_at || new Date().toISOString(),
    });
  } catch {
    // non-fatal fallback
  }
}

export async function deleteCloudCartItem(itemId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !isUuid(itemId)) return;
  try {
    await supabase.from('cart_items').delete().eq('id', itemId);
  } catch {
    // non-fatal fallback
  }
}

export async function insertCloudDemoOrder(order: DemoOrder): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !isUuid(order.id) || !isUuid(order.circle_id)) return;
  try {
    const { error } = await supabase.from('demo_orders').insert({
      id: order.id,
      order_code: order.order_code,
      circle_id: order.circle_id,
      circle_name: order.circle_name,
      session_id: isUuid(order.session_id) ? order.session_id : null,
      placed_by_id: order.placed_by_id,
      placed_by_name: order.placed_by_name,
      restaurant_name: order.restaurant_name,
      restaurant_id: order.restaurant_id,
      subtotal_paise: order.subtotal_paise,
      delivery_fee_paise: order.delivery_fee_paise,
      platform_fee_paise: order.platform_fee_paise,
      discount_paise: order.discount_paise,
      total_paise: order.total_paise,
      total_items_count: order.total_items_count,
      status: order.status,
      delivery_location: order.delivery_location,
      delivery_instructions: order.delivery_instructions || null,
      member_breakdowns: order.member_breakdowns,
      created_at: order.created_at,
    });
    if (error) return;

    const itemRows = order.member_breakdowns.flatMap((mb) =>
      (mb.items || []).map((ci) => ({
        order_id: order.id,
        user_id: mb.user_id,
        user_name: mb.user_name,
        item_name: ci.item_name,
        item_price_paise: ci.item_price_paise,
        quantity: ci.quantity,
        total_paise: ci.item_price_paise * ci.quantity,
        is_veg: ci.item_is_veg,
      }))
    );
    if (itemRows.length > 0) {
      await supabase.from('demo_order_items').insert(itemRows);
    }
  } catch {
    // non-fatal fallback
  }
}

export async function insertCloudMealWindow(windowItem: RecurringMealWindow, createdBy: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !isUuid(windowItem.id) || !isUuid(createdBy)) return;
  try {
    await supabase.from('recurring_meal_windows').insert({
      id: windowItem.id,
      circle_id: windowItem.circle_id,
      meal_type: windowItem.meal_type,
      title: windowItem.title,
      target_time: windowItem.target_time,
      cutoff_minutes_before: windowItem.cutoff_minutes_before,
      recurrence: windowItem.recurrence,
      preferred_restaurant_id: windowItem.preferred_restaurant_id || null,
      preferred_restaurant_name: windowItem.preferred_restaurant_name || null,
      pickup_point: windowItem.pickup_point,
      active: windowItem.active,
      created_by: createdBy,
      created_at: windowItem.created_at,
    });
  } catch {
    // non-fatal fallback
  }
}

export async function upsertCloudVoteSession(voteSession: CircleVoteSession, insertOptions = false): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !isUuid(voteSession.id) || !isUuid(voteSession.circle_id)) return;
  try {
    await supabase.from('circle_vote_sessions').upsert({
      id: voteSession.id,
      circle_id: voteSession.circle_id,
      meal_session_id: isUuid(voteSession.meal_session_id) ? voteSession.meal_session_id : null,
      created_by: voteSession.created_by,
      title: voteSession.title,
      status: voteSession.status,
      cutoff_time: voteSession.cutoff_time,
      winning_option_id: isUuid(voteSession.winning_option_id) ? voteSession.winning_option_id : null,
      winning_restaurant_id: voteSession.winning_restaurant_id || null,
      winning_restaurant_name: voteSession.winning_restaurant_name || null,
      winner_reason: voteSession.winner_reason || null,
      ai_summary: voteSession.ai_summary || null,
      created_at: voteSession.created_at,
      updated_at: voteSession.updated_at,
    });

    if (insertOptions && voteSession.options.length > 0) {
      await supabase.from('circle_vote_options').upsert(
        voteSession.options.map((opt) => ({
          id: opt.id,
          session_id: voteSession.id,
          restaurant_id: opt.restaurant_id,
          restaurant_name: opt.restaurant_name,
          restaurant_image: opt.restaurant_image || null,
          cuisine: opt.cuisine,
          price_range_text: opt.price_range_text,
          group_compatibility_score: opt.group_compatibility_score,
          estimated_group_subtotal_paise: opt.estimated_group_subtotal_paise,
          dietary_summary: opt.dietary_summary,
          budget_summary: opt.budget_summary,
          source: opt.source,
          vote_count: opt.vote_count,
        }))
      );
    }
  } catch {
    // non-fatal fallback
  }
}

export async function upsertCloudVote(vote: CircleVote): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !isUuid(vote.session_id) || !isUuid(vote.option_id) || !isUuid(vote.user_id)) return;
  try {
    await supabase.from('circle_votes').upsert(
      {
        session_id: vote.session_id,
        option_id: vote.option_id,
        user_id: vote.user_id,
        user_name: vote.user_name,
        user_avatar: vote.user_avatar || null,
        voted_at: vote.voted_at,
      },
      { onConflict: 'session_id,user_id' }
    );
  } catch {
    // non-fatal fallback
  }
}

export async function upsertCloudRescueIssue(
  issue: OrderRescueIssue,
  status: 'detected' | 'resolved' | 'dismissed',
  selectedReplacementId?: string
): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !isUuid(issue.id) || !isUuid(issue.session_id)) return;
  try {
    await supabase.from('order_rescue_events').upsert({
      id: issue.id,
      session_id: issue.session_id,
      circle_id: issue.circle_id,
      user_id: issue.user_id,
      user_name: issue.user_name,
      scenario: issue.scenario,
      original_dish_id: issue.original_dish_id,
      original_dish_name: issue.original_dish_name,
      original_price_paise: issue.original_price_paise,
      reason: issue.reason,
      status,
      suggested_alternatives: issue.suggested_alternatives,
      selected_replacement_id: selectedReplacementId || null,
      resolved_at: status === 'resolved' ? new Date().toISOString() : null,
      created_at: issue.created_at,
    });
  } catch {
    // non-fatal fallback
  }
}

// ============================================================================
// PHASE 10 ECOSYSTEM CLOUD PERSISTENCE (Supabase RLS-enforced)
// ============================================================================

export async function fetchCloudWallet(userId: string): Promise<{
  config: FoodBudgetConfig | null;
  expenses: FoodExpense[];
}> {
  if (!isSupabaseConfigured || !supabase || !isUuid(userId)) {
    return { config: null, expenses: [] };
  }
  try {
    const [budgetRes, expRes] = await Promise.all([
      supabase.from('food_budgets').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('food_expenses').select('*').eq('user_id', userId).order('expense_date', { ascending: false }).limit(200),
    ]);
    const config: FoodBudgetConfig | null = budgetRes.data
      ? {
          user_id: budgetRes.data.user_id,
          weekly_budget_paise: budgetRes.data.weekly_budget_paise ?? 0,
          monthly_budget_paise: budgetRes.data.monthly_budget_paise ?? 0,
          category_limits_paise: budgetRes.data.category_limits_paise || {},
          warning_threshold_pct: budgetRes.data.warning_threshold_pct ?? 80,
          updated_at: budgetRes.data.updated_at || new Date().toISOString(),
        }
      : null;
    const expenses: FoodExpense[] = (expRes.data || []).map((row) => ({
      id: row.id,
      user_id: row.user_id,
      title: row.title,
      category: row.category as FoodExpense['category'],
      amount_paise: row.amount_paise,
      date: row.expense_date,
      is_verified_order: Boolean(row.is_verified_order),
      is_refunded: Boolean(row.is_refunded),
      idempotency_key: row.idempotency_key || undefined,
      created_at: row.created_at,
    }));
    return { config, expenses };
  } catch {
    return { config: null, expenses: [] };
  }
}

export async function upsertCloudFoodBudget(config: FoodBudgetConfig): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase || !isUuid(config.user_id)) return false;
  try {
    const { error } = await supabase.from('food_budgets').upsert({
      user_id: config.user_id,
      weekly_budget_paise: Math.max(0, Math.round(config.weekly_budget_paise)),
      monthly_budget_paise: Math.max(0, Math.round(config.monthly_budget_paise)),
      category_limits_paise: config.category_limits_paise || {},
      warning_threshold_pct: Math.min(100, Math.max(0, Math.round(config.warning_threshold_pct))),
      updated_at: new Date().toISOString(),
    });
    return !error;
  } catch {
    return false;
  }
}

export async function upsertCloudFoodExpense(expense: FoodExpense): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase || !isUuid(expense.user_id)) return false;
  try {
    const expenseDate = expense.date.slice(0, 10);
    const payload = {
      ...(isUuid(expense.id) ? { id: expense.id } : {}),
      user_id: expense.user_id,
      title: expense.title.slice(0, 160),
      category: expense.category,
      amount_paise: Math.max(0, Math.round(expense.amount_paise)),
      expense_date: expenseDate,
      is_verified_order: Boolean(expense.is_verified_order),
      is_refunded: Boolean(expense.is_refunded),
      idempotency_key: expense.idempotency_key || null,
      updated_at: new Date().toISOString(),
    };
    const { error } = expense.idempotency_key
      ? await supabase.from('food_expenses').upsert(payload, { onConflict: 'user_id,idempotency_key' })
      : await supabase.from('food_expenses').upsert(payload);
    return !error;
  } catch {
    return false;
  }
}

export async function deleteCloudFoodExpense(expenseId: string, userId: string): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase || !isUuid(expenseId) || !isUuid(userId)) return false;
  try {
    const { error } = await supabase.from('food_expenses').delete().eq('id', expenseId).eq('user_id', userId);
    return !error;
  } catch {
    return false;
  }
}

export async function fetchCloudWeeklyPlan(userId: string, weekStartDate: string): Promise<WeeklyMealPlan | null> {
  if (!isSupabaseConfigured || !supabase || !isUuid(userId)) return null;
  try {
    const { data: planRow } = await supabase
      .from('weekly_meal_plans')
      .select('*')
      .eq('user_id', userId)
      .eq('week_start_date', weekStartDate)
      .maybeSingle();
    if (!planRow) return null;
    const { data: itemRows } = await supabase
      .from('weekly_meal_plan_items')
      .select('*')
      .eq('plan_id', planRow.id);
    const items: WeeklyMealPlan['items'] = (itemRows || []).map((r) => ({
      day: r.day_of_week as WeeklyMealPlan['items'][0]['day'],
      meal_type: r.meal_type as WeeklyMealPlan['items'][0]['meal_type'],
      is_locked: Boolean(r.is_locked),
      restaurant_id: r.restaurant_id || undefined,
      dish_name: r.dish_name || undefined,
      estimated_price_paise: r.estimated_price_paise ?? 0,
      is_veg: Boolean(r.is_veg),
    }));
    const total = items.reduce((s, i) => s + i.estimated_price_paise, 0);
    return {
      id: planRow.id,
      user_id: planRow.user_id,
      week_start_date: planRow.week_start_date,
      items,
      total_estimated_paise: total,
      created_at: planRow.created_at,
      updated_at: planRow.updated_at,
    };
  } catch {
    return null;
  }
}

export async function upsertCloudWeeklyPlan(plan: WeeklyMealPlan): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase || !isUuid(plan.user_id)) return false;
  try {
    const { data: saved, error } = await supabase
      .from('weekly_meal_plans')
      .upsert(
        {
          ...(isUuid(plan.id) ? { id: plan.id } : {}),
          user_id: plan.user_id,
          week_start_date: plan.week_start_date.slice(0, 10),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,week_start_date' }
      )
      .select('id')
      .single();
    if (error || !saved) return false;
    await supabase.from('weekly_meal_plan_items').delete().eq('plan_id', saved.id);
    if (plan.items.length > 0) {
      await supabase.from('weekly_meal_plan_items').insert(
        plan.items.map((it) => ({
          plan_id: saved.id,
          day_of_week: it.day,
          meal_type: it.meal_type,
          is_locked: it.is_locked,
          restaurant_id: it.restaurant_id || null,
          dish_name: it.dish_name || null,
          estimated_price_paise: Math.max(0, Math.round(it.estimated_price_paise)),
          is_veg: it.is_veg,
        }))
      );
    }
    return true;
  } catch {
    return false;
  }
}

export async function fetchCloudTimetable(userId: string): Promise<TimetableAvailability[]> {
  if (!isSupabaseConfigured || !supabase || !isUuid(userId)) return [];
  try {
    const { data } = await supabase
      .from('timetable_availabilities')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true });
    return (data || []).map((r) => ({
      id: r.id,
      user_id: r.user_id,
      day_of_week: r.day_of_week,
      free_start_time: r.free_start_time,
      free_end_time: r.free_end_time,
    }));
  } catch {
    return [];
  }
}

export async function upsertCloudTimetableWindow(item: TimetableAvailability): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase || !isUuid(item.user_id)) return false;
  try {
    const { error } = await supabase.from('timetable_availabilities').upsert({
      ...(isUuid(item.id) ? { id: item.id } : {}),
      user_id: item.user_id,
      day_of_week: item.day_of_week,
      free_start_time: item.free_start_time,
      free_end_time: item.free_end_time,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function deleteCloudTimetableWindow(id: string, userId: string): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase || !isUuid(id) || !isUuid(userId)) return false;
  try {
    const { error } = await supabase.from('timetable_availabilities').delete().eq('id', id).eq('user_id', userId);
    return !error;
  } catch {
    return false;
  }
}

export async function fetchCloudNutritionPrefs(userId: string): Promise<NutritionPreferences | null> {
  if (!isSupabaseConfigured || !supabase || !isUuid(userId)) return null;
  try {
    const { data } = await supabase.from('nutrition_preferences').select('*').eq('user_id', userId).maybeSingle();
    if (!data) return null;
    return {
      user_id: data.user_id,
      prefer_high_protein: Boolean(data.prefer_high_protein),
      prefer_low_calorie: Boolean(data.prefer_low_calorie),
      avoid_ingredients: Array.isArray(data.avoid_ingredients) ? data.avoid_ingredients : [],
      updated_at: data.updated_at,
    };
  } catch {
    return null;
  }
}

export async function upsertCloudNutritionPrefs(prefs: NutritionPreferences): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase || !isUuid(prefs.user_id)) return false;
  try {
    const { error } = await supabase.from('nutrition_preferences').upsert({
      user_id: prefs.user_id,
      prefer_high_protein: prefs.prefer_high_protein,
      prefer_low_calorie: prefs.prefer_low_calorie,
      avoid_ingredients: prefs.avoid_ingredients,
      updated_at: new Date().toISOString(),
    });
    return !error;
  } catch {
    return false;
  }
}

export async function fetchCloudRewards(userId: string): Promise<RewardAchievement[]> {
  if (!isSupabaseConfigured || !supabase || !isUuid(userId)) return [];
  try {
    const { data } = await supabase
      .from('reward_achievements')
      .select('*')
      .eq('user_id', userId)
      .order('earned_at', { ascending: false });
    return (data || []).flatMap((r) => {
      const def = REWARD_DEFINITIONS.find((d) => d.badge_id === r.badge_id);
      if (!def) return [];
      return [{
        id: r.id,
        user_id: r.user_id,
        badge_id: def.badge_id,
        title: def.title,
        description: def.description,
        icon: def.icon,
        category: def.category,
        earned_at: r.earned_at,
      }];
    });
  } catch {
    return [];
  }
}

export async function awardCloudAchievement(userId: string, badgeId: string, uniqueEventId: string): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase || !isUuid(userId)) return false;
  if (!REWARD_DEFINITIONS.some((d) => d.badge_id === badgeId)) return false;
  try {
    const { error } = await supabase.from('reward_achievements').upsert(
      { user_id: userId, badge_id: badgeId, unique_event_id: uniqueEventId },
      { onConflict: 'user_id,unique_event_id' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function fetchCloudCampusPools(circleId: string): Promise<CampusPoolProposal[]> {
  if (!isSupabaseConfigured || !supabase || !isUuid(circleId)) return [];
  try {
    const { data } = await supabase
      .from('campus_pools')
      .select('*, campus_pool_participants(*)')
      .or(`initiating_circle_id.eq.${circleId},invited_circle_ids.cs.{${circleId}}`)
      .order('created_at', { ascending: false })
      .limit(20);
    return (data || []).map((row) => {
      const parts = (row.campus_pool_participants || []) as Array<{ circle_id: string; individual_subtotal_paise: number }>;
      const individual_subtotals: Record<string, number> = {};
      let combined = 0;
      for (const p of parts) {
        individual_subtotals[p.circle_id] = p.individual_subtotal_paise;
        combined += p.individual_subtotal_paise;
      }
      return {
        id: row.id,
        initiating_circle_id: row.initiating_circle_id,
        initiating_circle_name: '',
        invited_circle_ids: row.invited_circle_ids || [],
        participating_circle_ids: parts.map((p) => p.circle_id),
        restaurant_id: row.restaurant_id,
        restaurant_name: row.restaurant_name || row.restaurant_id,
        meal_window_title: row.meal_window_title || 'Coordinated Meal Window',
        pickup_location: row.pickup_location,
        status: row.status,
        combined_subtotal_paise: combined,
        individual_subtotals,
        estimated_savings_paise: 0,
        cutoff_time: row.cutoff_time,
        created_at: row.created_at,
        created_by: row.created_by,
      };
    });
  } catch {
    return [];
  }
}

export async function upsertCloudCampusPool(pool: CampusPoolProposal, actorUserId: string): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase || !isUuid(actorUserId) || !isUuid(pool.initiating_circle_id)) return false;
  try {
    const { data: saved, error } = await supabase
      .from('campus_pools')
      .upsert({
        ...(isUuid(pool.id) ? { id: pool.id } : {}),
        initiating_circle_id: pool.initiating_circle_id,
        restaurant_id: pool.restaurant_id,
        restaurant_name: pool.restaurant_name,
        meal_window_title: pool.meal_window_title,
        pickup_location: pool.pickup_location,
        invited_circle_ids: pool.invited_circle_ids.filter(isUuid),
        status: pool.status,
        cutoff_time: pool.cutoff_time,
        created_by: isUuid(pool.created_by) ? pool.created_by : actorUserId,
        updated_at: new Date().toISOString(),
      })
      .select('id')
      .single();
    if (error || !saved) return false;
    for (const cid of pool.participating_circle_ids.filter(isUuid)) {
      await supabase.from('campus_pool_participants').upsert(
        {
          pool_id: saved.id,
          circle_id: cid,
          individual_subtotal_paise: Math.max(0, Math.round(pool.individual_subtotals[cid] || 0)),
        },
        { onConflict: 'pool_id,circle_id' }
      );
    }
    return true;
  } catch {
    return false;
  }
}

export async function fetchCloudCampusEvents(organizerId: string): Promise<CampusEventCatering[]> {
  if (!isSupabaseConfigured || !supabase || !isUuid(organizerId)) return [];
  try {
    const { data } = await supabase
      .from('campus_events')
      .select('*')
      .eq('organizer_id', organizerId)
      .order('created_at', { ascending: false })
      .limit(25);
    return (data || []).map((r) => ({
      id: r.id,
      organizer_id: r.organizer_id,
      organizer_name: 'You (organizer)',
      event_name: r.event_name,
      event_type: r.event_type,
      event_date: r.event_date,
      expected_attendance: r.expected_attendance,
      confirmed_attendance: r.confirmed_attendance,
      per_person_budget_paise: r.per_person_budget_paise,
      total_budget_paise: r.total_budget_paise,
      dietary_distribution: r.dietary_distribution || { veg: 0, non_veg: 0, jain: 0, vegan: 0 },
      status: r.status,
      pickup_checklist: Array.isArray(r.pickup_checklist) ? r.pickup_checklist : [],
      created_at: r.created_at,
    }));
  } catch {
    return [];
  }
}

export async function upsertCloudCampusEvent(event: CampusEventCatering): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase || !isUuid(event.organizer_id)) return false;
  try {
    const { error } = await supabase.from('campus_events').upsert({
      ...(isUuid(event.id) ? { id: event.id } : {}),
      organizer_id: event.organizer_id,
      event_name: event.event_name.slice(0, 140),
      event_type: event.event_type,
      event_date: event.event_date.slice(0, 10),
      expected_attendance: event.expected_attendance,
      confirmed_attendance: event.confirmed_attendance,
      per_person_budget_paise: Math.max(0, Math.round(event.per_person_budget_paise)),
      total_budget_paise: Math.max(0, Math.round(event.total_budget_paise)),
      dietary_distribution: event.dietary_distribution,
      pickup_checklist: event.pickup_checklist,
      status: event.status,
      updated_at: new Date().toISOString(),
    });
    return !error;
  } catch {
    return false;
  }
}
