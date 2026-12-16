import { CampusEventCatering } from '@/types/phase10';
import { Restaurant } from '@/types';

/**
 * Event catering planner — estimates only. No guaranteed capacity, no live bulk orders.
 * Handles 20–500 participants via aggregates (no per-person cards needed).
 */
export function estimateEventFoodPlan(
  event: CampusEventCatering,
  restaurants: Restaurant[]
): { estimated_total_paise: number; per_person_paise: number; feasible_restaurants: { id: string; name: string; avg_item_paise: number; within_budget: boolean }[]; assumptions: string[]; capacity_note: string } {
  const rawAttendees = event.confirmed_attendance || event.expected_attendance || 0;
  const attendees = Number.isFinite(rawAttendees) ? Math.min(500, Math.max(1, Math.trunc(rawAttendees))) : 1;
  const feasible = (restaurants || []).map((r) => {
    const items = (r.menu_categories || []).flatMap((c) => c.items || []);
    const avg = items.length ? Math.round(items.reduce((s, i) => s + i.price_paise, 0) / items.length) : 0;
    return { id: r.id, name: r.name, avg_item_paise: avg, within_budget: avg <= event.per_person_budget_paise };
  }).sort((a, b) => a.avg_item_paise - b.avg_item_paise).slice(0, 5);

  const cheapest = feasible[0]?.avg_item_paise || event.per_person_budget_paise;
  const estimated = attendees * cheapest;
  return {
    estimated_total_paise: estimated,
    per_person_paise: cheapest,
    feasible_restaurants: feasible,
    assumptions: [
      `Based on ${attendees} ${event.confirmed_attendance ? 'confirmed' : 'expected'} attendees (1 meal per person for estimate).`,
      'Uses average catalog menu price as per-person estimate — actual menu selection changes totals.',
      'Packaging, bulk discounts and taxes are NOT included unless the restaurant confirms them.',
    ],
    capacity_note: 'Restaurant capacity for bulk orders is not verified via any catering API. Treat as a planning estimate / catering enquiry until the restaurant confirms.',
  };
}

export function validateEventTransition(current: CampusEventCatering['status'], next: CampusEventCatering['status']): boolean {
  const allowed: Record<string, string[]> = { planning: ['menu_proposed', 'cancelled'], menu_proposed: ['approved', 'cancelled'], approved: ['completed', 'cancelled'], completed: [], cancelled: [] };
  return (allowed[current] || []).includes(next);
}

export function paginateAttendees<T>(items: T[], page: number, pageSize = 50): { pageItems: T[]; totalPages: number; total: number } {
  const list = items || [];
  const safeSize = Number.isFinite(pageSize) && pageSize > 0 ? Math.trunc(pageSize) : 50;
  const safePageInput = Number.isFinite(page) ? Math.trunc(page) : 1;
  const totalPages = Math.max(1, Math.ceil(list.length / safeSize));
  const safePage = Math.min(Math.max(1, safePageInput), totalPages);
  return { pageItems: list.slice((safePage - 1) * safeSize, safePage * safeSize), totalPages, total: list.length };
}
