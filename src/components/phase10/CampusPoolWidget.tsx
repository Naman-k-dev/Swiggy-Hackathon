'use client';

import React, { useState, useEffect } from 'react';
import { Users, Sparkles, Lock, CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatPaise } from '@/lib/utils';
import { CampusPoolProposal } from '@/types/phase10';
import { useApp } from '@/lib/store/demo-context';
import { transitionPool, approveCircleToPool } from '@/lib/phase10/campus-pool-engine';
import { fetchCloudCampusPools, upsertCloudCampusPool, isUuid } from '@/lib/supabase/cloud-sync';
import { readLocalP10, writeLocalP10 } from '@/lib/phase10/persistence';

interface CampusPoolWidgetProps {
  circleId: string;
  circleName: string;
  onProposePool?: (restaurantId: string, restaurantName: string) => void;
}

export function CampusPoolWidget({ circleId, circleName }: CampusPoolWidgetProps) {
  const { currentUser, isDemoMode, circles, getCircleMembers, getSession, getSessionCartItems, restaurants } = useApp();
  const [activePool, setActivePool] = useState<CampusPoolProposal | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const members = getCircleMembers(circleId);
  const isAdmin = members.some((m) => m.user_id === currentUser.id && m.role === 'admin');
  const activeSession = getSession(circleId);
  const cartItems = activeSession ? getSessionCartItems(activeSession.id) : [];
  const circleSubtotalPaise = cartItems.reduce((s, i) => s + i.item_price_paise * i.quantity, 0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const local = readLocalP10<CampusPoolProposal | null>(circleId, 'pool', isDemoMode, null);
      if (!isDemoMode && isUuid(circleId)) {
        const cloud = await fetchCloudCampusPools(circleId);
        if (!active) return;
        setActivePool(cloud[0] || local);
      } else {
        setActivePool(local);
      }
    };
    load();
    return () => { active = false; };
  }, [circleId, isDemoMode]);

  const savePool = async (pool: CampusPoolProposal | null) => {
    setActivePool(pool);
    writeLocalP10(circleId, 'pool', isDemoMode, pool);
    if (pool && !isDemoMode && isUuid(currentUser.id) && isUuid(circleId)) {
      await upsertCloudCampusPool(pool, currentUser.id);
    }
  };

  const handleProposePool = async () => {
    if (!isAdmin) {
      setErrorMsg('Only Circle admins can propose a CampusPool.');
      return;
    }
    setErrorMsg(null);
    const restId = activeSession?.restaurant_id || restaurants[0]?.id || 'rest-1';
    const restName = restaurants.find((r) => r.id === restId)?.name || 'Campus Hub Kitchen';
    const invitedIds = circles.filter((c) => c.id !== circleId).slice(0, 2).map((c) => c.id);
    const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `pool-${Date.now()}`;
    const proposal: CampusPoolProposal = {
      id,
      initiating_circle_id: circleId,
      initiating_circle_name: circleName,
      invited_circle_ids: invitedIds,
      participating_circle_ids: [circleId],
      restaurant_id: restId,
      restaurant_name: restName,
      meal_window_title: 'Coordinated Campus Window (Simulation)',
      pickup_location: 'Main Gate Pickup Hub',
      status: 'approval_pending',
      combined_subtotal_paise: circleSubtotalPaise,
      individual_subtotals: { [circleId]: circleSubtotalPaise },
      estimated_savings_paise: 0,
      cutoff_time: activeSession?.cutoff_time || new Date(Date.now() + 30 * 60000).toISOString(),
      created_at: new Date().toISOString(),
      created_by: currentUser.id,
    };
    await savePool(proposal);
  };

  const handleApproveInvited = async (invitedId: string) => {
    if (!activePool) return;
    const res = approveCircleToPool(activePool, invitedId, { userId: currentUser.id, isCircleAdmin: isAdmin });
    if (!res.success) {
      setErrorMsg(res.reason || 'Could not approve circle');
      return;
    }
    setErrorMsg(null);
    await savePool(res.pool);
  };

  const handleTransition = async (next: CampusPoolProposal['status']) => {
    if (!activePool || !isAdmin) {
      setErrorMsg('Only Circle admins can update pool status.');
      return;
    }
    const res = transitionPool(activePool, next);
    if (!res.success) {
      setErrorMsg(res.reason || 'Invalid transition');
      return;
    }
    setErrorMsg(null);
    await savePool(res.pool);
  };

  return (
    <div className="rounded-2xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm border border-orange-200/60 dark:border-orange-500/30 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-orange-100 dark:bg-orange-950/40 flex items-center justify-center text-swiggy-orange font-bold text-sm">
            🤝
          </div>
          <div>
            <h3 className="font-bold text-sm text-charcoal-900 dark:text-white">CampusPool Coordination</h3>
            <p className="text-[11px] text-charcoal-500 dark:text-slate-400">Simulated multi-circle coordination (orders are not auto-merged)</p>
          </div>
        </div>
        <Badge variant="warning" size="sm" className="text-[10px] font-bold uppercase">
          {activePool ? activePool.status.replace('_', ' ') : 'Ready'}
        </Badge>
      </div>

      {errorMsg && <p className="text-[11px] text-red-600 dark:text-red-400">{errorMsg}</p>}

      {activePool ? (
        <div className="space-y-2.5 bg-orange-50/50 dark:bg-slate-800/60 p-3 rounded-xl border border-orange-200/40 dark:border-slate-700">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-charcoal-900 dark:text-white">{activePool.restaurant_name}</span>
            <span className="text-swiggy-orange font-black">Combined: {formatPaise(activePool.combined_subtotal_paise)}</span>
          </div>
          <p className="text-[11px] text-charcoal-600 dark:text-slate-300 flex items-center gap-1">
            <Users className="w-3 h-3 text-swiggy-orange" />
            <span>Participating: {activePool.participating_circle_ids.length} circle(s) • Cutoff {new Date(activePool.cutoff_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          </p>

          {activePool.invited_circle_ids.filter((id) => !activePool.participating_circle_ids.includes(id)).length > 0 && isAdmin && (
            <div className="flex flex-wrap gap-1.5">
              {activePool.invited_circle_ids
                .filter((id) => !activePool.participating_circle_ids.includes(id))
                .map((cid) => {
                  const cname = circles.find((c) => c.id === cid)?.name || cid.slice(0, 8);
                  return (
                    <Button key={cid} size="sm" variant="outline" onClick={() => handleApproveInvited(cid)} className="h-6 text-[10px] rounded-lg">
                      + Approve {cname}
                    </Button>
                  );
                })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {isAdmin && activePool.status === 'open' && (
              <Button size="sm" variant="outline" onClick={() => handleTransition('locked')} className="h-7 text-[10px] gap-1">
                <Lock className="w-3 h-3" /> Lock Pool
              </Button>
            )}
            {isAdmin && activePool.status === 'locked' && (
              <Button size="sm" onClick={() => handleTransition('finalized')} className="h-7 text-[10px] bg-emerald-600 text-white gap-1">
                <CheckCircle2 className="w-3 h-3" /> Finalize (Sim)
              </Button>
            )}
            {isAdmin && activePool.status !== 'finalized' && activePool.status !== 'cancelled' && (
              <Button size="sm" variant="outline" onClick={() => handleTransition('cancelled')} className="h-7 text-[10px] text-red-600 gap-1">
                <XCircle className="w-3 h-3" /> Cancel
              </Button>
            )}
            {(activePool.status === 'finalized' || activePool.status === 'cancelled') && (
              <Button size="sm" variant="outline" onClick={() => savePool(null)} className="h-7 text-[10px]">
                Start New Proposal
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="text-center py-2 space-y-2">
          <p className="text-xs text-charcoal-500 dark:text-slate-400">
            No active CampusPool proposals for this meal window. Propose a simulated coordinated session with nearby circles.
          </p>
          <Button
            size="sm"
            onClick={handleProposePool}
            className="w-full rounded-xl text-xs font-bold bg-swiggy-orange text-white hover:bg-swiggy-hover gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" /> Propose CampusPool Session
          </Button>
        </div>
      )}
    </div>
  );
}
