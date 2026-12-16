import { WeeklyMealPlan, WeeklyMealPlanItem, NutritionPreferences } from '@/types/phase10';
import { Restaurant, StudentProfile } from '@/types';

const DAYS: WeeklyMealPlanItem['day'][] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MEALS: WeeklyMealPlanItem['meal_type'][] = ['Breakfast', 'Lunch', 'Snacks', 'Dinner'];

/** Sanitise a budget input: non-finite / negative values become 0 (= "no hard budget"). */
export function safeBudgetPaise(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
}

/**
 * Deterministic variety rotation: given candidates sorted by price, pick the
 * cheapest candidate whose dish id is unused AND — when possible — whose
 * restaurant has not already been chosen in this plan, and (for the same
 * slot ordering) varies price tier. Falls back gracefully when the catalog
 * is too small to satisfy all constraints.
 */
function pickCandidate<T extends { restaurant: { id: string }; item: { id: string; price_paise: number } }>(
  candidates: T[],
  usedDishIds: Set<string>,
  usedRestaurantIds: Set<string>
): T | undefined {
  const unused = candidates.filter((c) => !usedDishIds.has(c.item.id) && Number.isFinite(c.item.price_paise));
  if (unused.length === 0) return undefined;
  const freshRestaurant = unused.find((c) => !usedRestaurantIds.has(c.restaurant.id));
  return freshRestaurant || unused[0];
}

/**
 * Deterministic weekly planner. Gemini NEVER invents items/prices.
 * Hard constraints: dietary, budget, one restaurant per ordering (planner picks single dish per slot from catalog).
 */
export function generateWeeklyPlanDeterministic(
  user: StudentProfile,
  restaurants: Restaurant[],
  weeklyBudgetPaise: number,
  _nutrition?: NutritionPreferences,
  lockedItems: WeeklyMealPlanItem[] = []
): { plan: WeeklyMealPlan | null; infeasibleReasons: string[] } {
  const lockedMap = new Map(lockedItems.filter((i) => i.is_locked).map((i) => [`${i.day}-${i.meal_type}`, i]));
  const items: WeeklyMealPlanItem[] = [];
  let total = 0;
  const usedDishIds = new Set<string>();
  const usedRestaurantIds = new Set<string>();
  const budgetPaise = safeBudgetPaise(weeklyBudgetPaise);

  // Flatten veg-compatible menu items sorted by price asc for budget feasibility.
  const candidates = (restaurants || []).flatMap((r) =>
    (r.menu_categories || []).flatMap((c) => (c.items || []).map((item) => ({ restaurant: r, item })))
  ).filter(({ item }) => user.dietary_pref === 'VEG' ? item.is_veg : true);

  if (candidates.length === 0) return { plan: null, infeasibleReasons: ['No menu items match your dietary preference in the current catalog.'] };

  candidates.sort((a, b) => a.item.price_paise - b.item.price_paise);

  // Seed used sets from locked slots so regeneration never duplicates them.
  for (const locked of lockedMap.values()) {
    if (locked.estimated_price_paise && Number.isFinite(locked.estimated_price_paise)) {
      // dish id unknown from locked item; mark restaurant as used for variety
      if (locked.restaurant_id) usedRestaurantIds.add(locked.restaurant_id);
    }
  }

  for (const day of DAYS) {
    for (const meal of MEALS) {
      const key = `${day}-${meal}`;
      const locked = lockedMap.get(key);
      if (locked) {
        items.push(locked);
        total += Number.isFinite(locked.estimated_price_paise) ? locked.estimated_price_paise : 0;
        continue;
      }
      // Cheapest unused dish, preferring a restaurant not yet used this week (variety).
      const pick = pickCandidate(candidates, usedDishIds, usedRestaurantIds) || candidates[0];
      usedDishIds.add(pick.item.id);
      usedRestaurantIds.add(pick.restaurant.id);
      items.push({
        day, meal_type: meal, is_locked: false,
        restaurant_id: pick.restaurant.id, restaurant_name: pick.restaurant.name,
        dish_name: pick.item.name, estimated_price_paise: pick.item.price_paise, is_veg: pick.item.is_veg,
      });
      total += pick.item.price_paise;
    }
  }

  if (budgetPaise > 0 && total > budgetPaise) {
    return {
      plan: null,
      infeasibleReasons: [
        `Cheapest feasible 7-day plan is ₹${(total / 100).toFixed(0)} which exceeds your weekly budget of ₹${(budgetPaise / 100).toFixed(0)}. Try skipping some slots, raising the budget, or locking cheaper meals. Locked meals total ₹${([...lockedMap.values()].reduce((s, i) => s + (Number.isFinite(i.estimated_price_paise) ? i.estimated_price_paise : 0), 0) / 100).toFixed(0)}.`,
      ],
    };
  }

  // Week start = Monday of the current week (IST), not "today".
  const now = new Date();
  const dayIdx = (now.getDay() + 6) % 7; // Monday=0
  const monday = new Date(now);
  monday.setDate(now.getDate() - dayIdx);
  const weekStart = monday.toISOString().slice(0, 10);

  return {
    plan: {
      id: `plan-${user.id}-${Date.now()}`,
      user_id: user.id,
      week_start_date: weekStart,
      items, total_estimated_paise: total,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    },
    infeasibleReasons: [],
  };
}

export function regenerateDay(plan: WeeklyMealPlan, day: WeeklyMealPlanItem['day'], restaurants: Restaurant[], user: StudentProfile): WeeklyMealPlan {
  // Preserve locked meals on that day; replace unlocked with cheapest unused
  // dishes not already used elsewhere in the plan (variety + no dupes).
  const otherDishNames = new Set(plan.items.filter((i) => i.day !== day).map((i) => i.dish_name));
  const candidates = (restaurants || []).flatMap((r) => (r.menu_categories || []).flatMap((c) => (c.items || []).map((item) => ({ restaurant: r, item })))).filter(({ item }) => (user.dietary_pref === 'VEG' ? item.is_veg : true) && !otherDishNames.has(item.name));
  candidates.sort((a, b) => a.item.price_paise - b.item.price_paise);
  const usedDishIds = new Set<string>();
  const usedRestaurantIds = new Set<string>(
    plan.items.filter((i) => i.day !== day).map((i) => i.restaurant_id).filter((id): id is string => Boolean(id))
  );
  const items = plan.items.map((it) => {
    if (it.day !== day || it.is_locked) return it;
    const pick = pickCandidate(candidates, usedDishIds, usedRestaurantIds);
    if (!pick) return it;
    usedDishIds.add(pick.item.id);
    usedRestaurantIds.add(pick.restaurant.id);
    return { ...it, restaurant_id: pick.restaurant.id, restaurant_name: pick.restaurant.name, dish_name: pick.item.name, estimated_price_paise: pick.item.price_paise, is_veg: pick.item.is_veg };
  });
  return { ...plan, items, total_estimated_paise: items.reduce((s, i) => s + (Number.isFinite(i.estimated_price_paise) ? i.estimated_price_paise : 0), 0), updated_at: new Date().toISOString() };
}
