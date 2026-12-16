import { MenuItem } from '@/types';

/**
 * Nutrition: NEVER invent calories/protein for restaurant meals.
 * Only tags / veg flag / bestseller signals that exist in catalog data are used.
 * Unknown => explicitly "unknown", source label required.
 */
export type NutritionSource = 'provider_supplied' | 'catalog_tag' | 'unknown';

export interface NutritionInsight {
  item_id: string;
  item_name: string;
  tags: string[];
  is_veg: boolean;
  protein_rich_hint: boolean; // tag-based hint only, not a gram claim
  variety_category: string;
  source: NutritionSource;
  disclaimer: string;
}

export function getNutritionInsight(item: MenuItem): NutritionInsight {
  const tags = item.tags || [];
  const joined = `${item.name} ${item.description} ${tags.join(' ')}`.toLowerCase();
  const proteinRich = /paneer|chicken|egg|dal|lentil|chole|soya|tofu|fish/.test(joined);
  let category = 'General';
  if (/biryani|rice/.test(joined)) category = 'Rice';
  else if (/pizza|burger|sandwich/.test(joined)) category = 'Fast Food';
  else if (/salad|fruit|sprout/.test(joined)) category = 'Fresh / Light';
  else if (/roll|wrap|paratha/.test(joined)) category = 'Wraps & Rolls';
  else if (/dosa|idli|uttapam/.test(joined)) category = 'South Indian';
  else if (/noodle|pasta|chinese/.test(joined)) category = 'Chinese';

  const hasTags = tags.length > 0;
  return {
    item_id: item.id, item_name: item.name, tags, is_veg: item.is_veg,
    protein_rich_hint: proteinRich, variety_category: category,
    source: hasTags ? 'catalog_tag' : 'unknown',
    disclaimer: hasTags
      ? 'Based on catalog tags only. Exact nutrition values are not provided by the restaurant — please confirm with the restaurant for allergies or medical needs.'
      : 'Nutrition information unavailable for this item. We do not estimate calories or macros.',
  };
}

export function filterByNutrition(items: MenuItem[], opts: { highProteinOnly?: boolean; avoidIngredients?: string[] }): MenuItem[] {
  return items.filter((it) => {
    const insight = getNutritionInsight(it);
    if (opts.highProteinOnly && !insight.protein_rich_hint) return false;
    if (opts.avoidIngredients?.length) {
      const hay = `${it.name} ${it.description} ${(it.tags || []).join(' ')}`.toLowerCase();
      if (opts.avoidIngredients.some((a) => a.trim() && hay.includes(a.trim().toLowerCase()))) return false;
    }
    return true;
  });
}

export function varietyDistribution(items: MenuItem[]) {
  const dist: Record<string, number> = {};
  items.forEach((it) => { const c = getNutritionInsight(it).variety_category; dist[c] = (dist[c] || 0) + 1; });
  return dist;
}
