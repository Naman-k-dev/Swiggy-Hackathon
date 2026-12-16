import { WeeklyMealPlan, WeeklyMealPlanItem, NutritionPreferences } from '@/types/phase10';
import { Restaurant, StudentProfile } from '@/types';

const DAYS: WeeklyMealPlanItem['day'][] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MEALS: WeeklyMealPlanItem['meal_type'][] = ['Breakfast', 'Lunch', 'Snacks', 'Dinner'];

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

  // Flatten veg-compatible menu items sorted by price asc for budget feasibility, then satisfaction proxy (bestseller/student pick)
  const candidates = restaurants.flatMap((r) =>
    r.menu_categories.flatMap((c) => c.items.map((item) => ({ restaurant: r, item })))
  ).filter(({ item }) => user.dietary_pref === 'VEG' ? item.is_veg : true);

  if (candidates.length === 0) return { plan: null, infeasibleReasons: ['No menu items match your dietary preference in the current catalog.'] };

  candidates.sort((a, b) => a.item.price_paise - b.item.price_paise);

  for (const day of DAYS) {
    for (const meal of MEALS) {
      const key = `${day}-${meal}`;
      const locked = lockedMap.get(key);
      if (locked) {
        items.push(locked);
        total += locked.estimated_price_paise;
        continue;
      }
      // Pick cheapest unused candidate (variety: rotate by index)
      const pick = candidates.find((c) => !usedDishIds.has(c.item.id)) || candidates[0];
      usedDishIds.add(pick.item.id);
      items.push({
        day, meal_type: meal, is_locked: false,
        restaurant_id: pick.restaurant.id, restaurant_name: pick.restaurant.name,
        dish_name: pick.item.name, estimated_price_paise: pick.item.price_paise, is_veg: pick.item.is_veg,
      });
      total += pick.item.price_paise;
    }
  }

  if (weeklyBudgetPaise > 0 && total > weeklyBudgetPaise) {
    return {
      plan: null,
      infeasibleReasons: [
        `Cheapest feasible 7-day plan is ₹${(total / 100).toFixed(0)} which exceeds your weekly budget of ₹${weeklyBudgetPaise / 100}. Try skipping some slots, raising the budget, or locking cheaper meals. Locked meals total ₹${[...lockedMap.values()].reduce((s, i) => s + i.estimated_price_paise, 0) / 100}.`,
      ],
    };
  }

  return {
    plan: {
      id: `plan-${user.id}-${Date.now()}`,
      user_id: user.id,
      week_start_date: new Date().toISOString().slice(0, 10),
      items, total_estimated_paise: total,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    },
    infeasibleReasons: [],
  };
}

export function regenerateDay(plan: WeeklyMealPlan, day: WeeklyMealPlanItem['day'], restaurants: Restaurant[], user: StudentProfile): WeeklyMealPlan {
  // Preserve locked meals on that day; replace unlocked with next cheapest unused
  const otherDishNames = new Set(plan.items.filter((i) => i.day !== day).map((i) => i.dish_name));
  const candidates = restaurants.flatMap((r) => r.menu_categories.flatMap((c) => c.items.map((item) => ({ restaurant: r, item })))).filter(({ item }) => (user.dietary_pref === 'VEG' ? item.is_veg : true) && !otherDishNames.has(item.name));
  candidates.sort((a, b) => a.item.price_paise - b.item.price_paise);
  let idx = 0;
  const items = plan.items.map((it) => {
    if (it.day !== day || it.is_locked) return it;
    const pick = candidates[idx++] || candidates[0];
    if (!pick) return it;
    return { ...it, restaurant_id: pick.restaurant.id, restaurant_name: pick.restaurant.name, dish_name: pick.item.name, estimated_price_paise: pick.item.price_paise, is_veg: pick.item.is_veg };
  });
  return { ...plan, items, total_estimated_paise: items.reduce((s, i) => s + i.estimated_price_paise, 0), updated_at: new Date().toISOString() };
}
