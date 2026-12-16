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
  const locA = (a.session.delivery_location || '').toLowerCase().trim();
  const locB = (b.session.delivery_location || '').toLowerCase().trim();
  if (!locA || !locB || locA !== locB) reasons.push('Different pickup location');
  // Window compatibility: overlap within 45 minutes. Fail closed — a
  // missing or unparseable cutoff on either side means compatibility is
  // unknown, not compatible.
  const tA = a.session.cutoff_time ? Date.parse(a.session.cutoff_time) : NaN;
  const tB = b.session.cutoff_time ? Date.parse(b.session.cutoff_time) : NaN;
  if (!Number.isFinite(tA) || !Number.isFinite(tB)) {
    reasons.push('Ordering windows do not overlap');
  } else if (Math.abs(tA - tB) > 45 * 60 * 1000) {
    reasons.push('Ordering windows do not overlap');
  }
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
  // Report double-finalization distinctly (checked before the generic
  // invalid-transition guard, which would otherwise shadow this reason).
  if (next === 'finalized' && pool.status === 'finalized') return { success: false, pool, reason: 'Pool already finalized' };
  if (!VALID_TRANSITIONS[pool.status].includes(next)) {
    return { success: false, pool, reason: `Invalid transition ${pool.status} -> ${next}` };
  }
  return { success: true, pool: { ...pool, status: next } };
}

export function calculatePoolTotals(subtotals: Record<string, number>) {
  const sanitized = Object.values(subtotals || {})
    .map((v) => (Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0))
    .filter((v) => v > 0);
  const combined = sanitized.reduce((s, v) => s + v, 0);
  const circles = sanitized.length;
  // Hypothetical savings vs standalone fee rule (subtotal > ₹400 → no fee;
  // else ₹30 fee). Pool merge-model: combined > ₹400 waives the shared fee.
  // A circle already above ₹400 standalone saves nothing; zero-value entries
  // don't count as participants. Labelled hypothetical — NOT guaranteed.
  const standaloneFeesPaise = sanitized.reduce((s, v) => s + (v > 40000 ? 0 : 3000), 0);
  const pooledFeePaise = combined > 40000 ? 0 : 3000;
  const hypotheticalSharedFeeSavingPaise =
    circles >= 2 ? Math.max(0, standaloneFeesPaise - pooledFeePaise) : 0;
  return { combinedSubtotalPaise: combined, participatingCircles: circles, hypotheticalSavingsPaise: hypotheticalSharedFeeSavingPaise, isSimulation: true as const };
}

export function approveCircleToPool(
  pool: CampusPoolProposal,
  circleId: string,
  actor: { userId: string; isCircleAdmin: boolean },
  now: Date = new Date()
): { success: boolean; pool: CampusPoolProposal; reason?: string } {
  if (!actor?.userId || !actor.isCircleAdmin) {
    return { success: false, pool, reason: 'Only the inviting circle admin can approve circles into a pool' };
  }
  // Lifecycle guards: approvals make no sense on finalized/cancelled/expired
  // pools or past the deadline — mirrors transitionPool semantics.
  if (pool.status !== 'proposed' && pool.status !== 'approval_pending') {
    return { success: false, pool, reason: `Cannot approve into a ${pool.status} pool` };
  }
  if (pool.cutoff_time && Number.isFinite(Date.parse(pool.cutoff_time)) && Date.parse(pool.cutoff_time) < now.getTime()) {
    return { success: false, pool, reason: 'Pool deadline exceeded — cannot approve' };
  }
  if (!pool.invited_circle_ids.includes(circleId) && circleId !== pool.initiating_circle_id) {
    return { success: false, pool, reason: 'Circle was not invited to this pool' };
  }
  if (pool.participating_circle_ids.includes(circleId)) {
    return { success: false, pool, reason: 'Duplicate membership prevented' };
  }
  let nextStatus: CampusPoolProposal['status'] = pool.status;
  if (pool.participating_circle_ids.length + 1 >= 2 && pool.status === 'approval_pending') {
    const transition = transitionPool(pool, 'open', now);
    if (!transition.success) {
      return { success: false, pool, reason: transition.reason || 'Cannot open pool' };
    }
    nextStatus = 'open';
  }
  return { success: true, pool: { ...pool, participating_circle_ids: [...pool.participating_circle_ids, circleId], status: nextStatus } };
}
