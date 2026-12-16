import { Restaurant } from '@/types';
import { MemberMealPreference } from '@/types/circlematch';
import { findGroupMatches } from '@/lib/circlematch/group-matcher';
import { BestBasketOption } from '@/types/phase10';

/**
 * Best Basket AI — wrapper around existing deterministic CircleMatch engine.
 * Does NOT create a conflicting recommendation logic.
 * Reuses findGroupMatches (budget-optimizer + preference-scorer) and re-labels
 * the 3 plans as: Lowest Feasible Cost / Best Group Preference / Best Balance.
 * Fees unknown => compares menu subtotals only, no guaranteed savings claim.
 */
export function getBestBasketOptions(
  preferences: MemberMealPreference[],
  restaurants: Restaurant[],
  groupBudgetPaise?: number
): { options: BestBasketOption[]; infeasibleReasons: { restaurantName: string; reasons: string[] }[]; evaluatedCount: number; feasibleCount: number } {
  // Bounded candidate set to avoid exponential search on large menus (engine is per-restaurant greedy, not combinatorial)
  const bounded = restaurants.slice(0, 40);
  const result = findGroupMatches(preferences, bounded);

  const labeled = result.recommendations.map((rec): BestBasketOption => {
    let type: BestBasketOption['recommendation_type'] = 'balanced_equity';
    if (rec.type === 'budget_friendly') type = 'lowest_cost';
    else if (rec.type === 'best_overall') type = 'best_satisfaction';
    else type = 'balanced_equity';

    return {
      id: `basket-${type}-${rec.restaurantId}`,
      restaurant_id: rec.restaurantId,
      restaurant_name: rec.restaurantName,
      restaurant_image: rec.restaurantImage,
      recommendation_type: type,
      member_breakdowns: rec.memberPlans.map((m) => ({
        user_id: m.userId,
        user_name: m.userName,
        dish_name: m.recommendedDish.dishName,
        price_paise: m.recommendedDish.pricePaise,
        satisfaction_pct: m.satisfactionScore,
      })),
      total_subtotal_paise: rec.subtotalPaise,
      delivery_fee_paise: rec.estimatedDeliveryFeePaise,
      total_paise: rec.estimatedTotalPaise,
      group_satisfaction_pct: rec.groupSatisfactionScore,
      fairness_score_pct: rec.fairnessScore,
      ai_explanation: rec.aiExplanation,
    };
  });

  // Sort for stable deterministic ranking: lowest_cost first by total, then satisfaction
  const order: Record<string, number> = { lowest_cost: 0, best_satisfaction: 1, balanced_equity: 2 };
  labeled.sort((a, b) => (order[a.recommendation_type] - order[b.recommendation_type]) || (a.total_paise - b.total_paise) || a.restaurant_id.localeCompare(b.restaurant_id));

  if (groupBudgetPaise !== undefined && Number.isFinite(groupBudgetPaise)) {
    // Strict: when a group budget is stated, NEVER return over-budget baskets
    // dressed as feasible. An empty result lets callers say "nothing fits"
    // instead of presenting the cheapest overage as a recommendation.
    const within = labeled.filter((o) => o.total_paise <= groupBudgetPaise);
    const reasons = [...result.infeasibleReasons];
    if (within.length === 0 && labeled.length > 0) {
      const cheapest = Math.min(...labeled.map((o) => o.total_paise));
      reasons.push({
        restaurantName: 'Group Budget Limit',
        reasons: [`Cheapest basket ₹${(cheapest / 100).toFixed(0)} exceeds group budget ₹${(groupBudgetPaise / 100).toFixed(0)}`],
      });
    }
    return { options: within, infeasibleReasons: reasons, evaluatedCount: result.evaluatedCount, feasibleCount: result.feasibleCount };
  }

  return { options: labeled, infeasibleReasons: result.infeasibleReasons, evaluatedCount: result.evaluatedCount, feasibleCount: result.feasibleCount };
}
