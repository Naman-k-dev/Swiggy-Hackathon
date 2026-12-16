import { RewardAchievement } from '@/types/phase10';

export const REWARD_DEFINITIONS = [
  { badge_id: 'first_circle', title: 'Circle Founder', description: 'Created your first Campus Circle', icon: '🏠', category: 'milestone' as const },
  { badge_id: 'first_join', title: 'Squad Joiner', description: 'Joined a Circle for the first time', icon: '🤝', category: 'participation' as const },
  { badge_id: 'first_vote', title: 'Decision Maker', description: 'Cast your first CircleVote', icon: '🗳️', category: 'participation' as const },
  { badge_id: 'first_group_plan', title: 'Meal Planner', description: 'Planned a group meal with CircleMatch', icon: '📋', category: 'participation' as const },
  { badge_id: 'first_simulated_order', title: 'Order Coordinator', description: 'Completed a simulated group order', icon: '🍱', category: 'milestone' as const },
  { badge_id: 'budget_set', title: 'Budget Conscious', description: 'Set a personal food budget in Campus Wallet', icon: '💰', category: 'budget' as const },
  { badge_id: 'weekly_planner', title: 'Week Ahead', description: 'Generated a weekly meal plan', icon: '📅', category: 'participation' as const },
  { badge_id: 'helpful_pickup', title: 'Pickup Hero', description: 'Helped coordinate pickup / marked collection', icon: '📍', category: 'coordination' as const },
] as const;

/**
 * Rewards are virtual demonstration points with NO monetary value.
 * Unique event_id prevents duplicate farming. Trusted logic: caller passes verified event types only.
 */
export function awardReward(
  existing: RewardAchievement[],
  userId: string,
  badgeId: string,
  uniqueEventId: string
): { awarded: boolean; achievements: RewardAchievement[]; reason?: string } {
  if (!userId || !userId.trim()) return { awarded: false, achievements: existing, reason: 'userId is required' };
  if (!uniqueEventId || !uniqueEventId.trim()) return { awarded: false, achievements: existing, reason: 'uniqueEventId is required' };
  const def = REWARD_DEFINITIONS.find((d) => d.badge_id === badgeId);
  if (!def) return { awarded: false, achievements: existing, reason: 'Unknown badge' };
  if (existing.some((a) => a.id === uniqueEventId)) return { awarded: false, achievements: existing, reason: 'Duplicate event prevented' };
  // Per-user check: one user earning a badge must not block every other user.
  // (The event-id check above stays global — uniqueEventId is globally unique.)
  if (existing.some((a) => a.user_id === userId && a.badge_id === badgeId)) return { awarded: false, achievements: existing, reason: 'Badge already earned' };
  const ach: RewardAchievement = { id: uniqueEventId, user_id: userId, badge_id: badgeId, title: def.title, description: def.description, icon: def.icon, category: def.category, earned_at: new Date().toISOString() };
  return { awarded: true, achievements: [...existing, ach] };
}

export const VIRTUAL_POINTS_PER_BADGE = 10;
export function totalVirtualPoints(achievements: RewardAchievement[]) {
  // Deduplicate by badge so a corrupted/hand-edited list cannot inflate points.
  const distinct = new Set((achievements || []).map((a) => a?.badge_id).filter(Boolean));
  return distinct.size * VIRTUAL_POINTS_PER_BADGE;
}
