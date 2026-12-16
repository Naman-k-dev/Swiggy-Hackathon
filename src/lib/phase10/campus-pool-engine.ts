import { CampusPoolProposal } from '@/types/phase10';
import { Circle, OrderingSession } from '@/types';

/**
 * CampusPool — coordination & simulation layer only.
 * Never merges actual paid orders. Never guarantees free delivery.
 * Lifecycle: proposed -> approval_pending -> open -> locked -> finalized (simulation) | cancelled | expired
 */
export function checkPoolCompatibility(
  a: { circle: Circle; session: OrderingSession },
  b: { circle: Circle; session: OrderingSession }
): { compatible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (a.circle.college !== b.circle.college) reasons.push('Different campus');
  if (a.session.restaurant_id !== b.session.restaurant_id) reasons.push('Different restaurant');
  if (a.session.delivery_location.toLowerCase().trim() !== b.session.delivery_location.toLowerCase().trim()) reasons.push('Different pickup location');
  // Window compatibility: overlap within 45 minutes
  const tA = a.session.cutoff_time ? new Date(a.session.cutoff_time).getTime() : 0;
  const tB = b.session.cutoff_time ? new Date(b.session.cutoff_time).getTime() : 0;
  if (tA && tB && Math.abs(tA - tB) > 45 * 60 * 1000) reasons.push('Ordering windows do not overlap');
  return { compatible: reasons.length === 0, reasons };
}

const VALID_TRANSITIONS: Record<CampusPoolProposal['status'], CampusPoolProposal['status'][]> = {
  proposed: ['approval_pending', 'cancelled', 'expired'],
  approval_pending: ['open', 'cancelled', 'expired'],
  open: ['locked', 'cancelled', 'expired'],
  locked: ['finalized', 'cancelled'],
  finalized: [],
  cancelled: [],
  expired: [],
};

export function transitionPool(pool: CampusPoolProposal, next: CampusPoolProposal['status'], now: Date = new Date()): { success: boolean; pool: CampusPoolProposal; reason?: string } {
  if (pool.cutoff_time && new Date(pool.cutoff_time) < now && ['open', 'approval_pending', 'proposed'].includes(pool.status) && next !== 'expired') {
    return { success: false, pool, reason: 'Pool deadline exceeded — pool expired' };
  }
  if (!VALID_TRANSITIONS[pool.status].includes(next)) {
    return { success: false, pool, reason: `Invalid transition ${pool.status} -> ${next}` };
  }
  // Prevent double finalization
  if (next === 'finalized' && pool.status === 'finalized') return { success: false, pool, reason: 'Pool already finalized' };
  return { success: true, pool: { ...pool, status: next } };
}

export function calculatePoolTotals(subtotals: Record<string, number>) {
  const combined = Object.values(subtotals).reduce((s, v) => s + v, 0);
  const circles = Object.keys(subtotals).length;
  // Hypothetical operational savings labelled clearly — NOT guaranteed. Estimated shared fees only if combined > free-delivery threshold logic mirror of finalizeSession.
  const hypotheticalSharedFeeSavingPaise = combined > 40000 ? circles * 3000 : 0;
  return { combinedSubtotalPaise: combined, participatingCircles: circles, hypotheticalSavingsPaise: hypotheticalSharedFeeSavingPaise, isSimulation: true as const };
}

export function approveCircleToPool(pool: CampusPoolProposal, circleId: string): { success: boolean; pool: CampusPoolProposal; reason?: string } {
  if (!pool.invited_circle_ids.includes(circleId) && circleId !== pool.initiating_circle_id) {
    return { success: false, pool, reason: 'Circle was not invited to this pool' };
  }
  if (pool.participating_circle_ids.includes(circleId)) {
    return { success: false, pool, reason: 'Duplicate membership prevented' };
  }
  const nextStatus = pool.participating_circle_ids.length + 1 >= 2 && pool.status === 'approval_pending' ? 'open' : pool.status;
  return { success: true, pool: { ...pool, participating_circle_ids: [...pool.participating_circle_ids, circleId], status: nextStatus } };
}
