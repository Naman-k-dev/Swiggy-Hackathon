'use client';

import React, { useState } from 'react';
import { Users, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatPaise } from '@/lib/utils';
import { CampusPoolProposal } from '@/types/phase10';

interface CampusPoolWidgetProps {
  circleId: string;
  circleName: string;
  onProposePool?: (restaurantId: string, restaurantName: string) => void;
}

export function CampusPoolWidget({ circleId, circleName }: CampusPoolWidgetProps) {
  const [activePool, setActivePool] = useState<CampusPoolProposal | null>(null);

  const handleCreateMockPool = () => {
    const mockPool: CampusPoolProposal = {
      id: `pool-${Date.now()}`,
      initiating_circle_id: circleId,
      initiating_circle_name: circleName,
      invited_circle_ids: ['circle-hostel-dinner-crew', 'circle-hackathon-fuel'],
      participating_circle_ids: [circleId, 'circle-hostel-dinner-crew'],
      restaurant_id: 'rest-1',
      restaurant_name: 'Bikkgane Biryani (PW Campus Hub)',
      meal_window_title: 'Hostel Dinner Coordinated Window',
      pickup_location: 'Campus Main Gate Hub',
      status: 'open',
      combined_subtotal_paise: 185000,
      individual_subtotals: { [circleId]: 95000, 'circle-hostel-dinner-crew': 90000 },
      estimated_savings_paise: 12000,
      cutoff_time: new Date(Date.now() + 25 * 60000).toISOString(),
      created_at: new Date().toISOString(),
      created_by: 'Admin',
    };
    setActivePool(mockPool);
  };

  return (
    <div className="rounded-2xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm border border-orange-200/60 dark:border-orange-500/30">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-orange-100 dark:bg-orange-950/40 flex items-center justify-center text-swiggy-orange font-bold text-sm">
            🤝
          </div>
          <div>
            <h3 className="font-bold text-sm text-charcoal-900 dark:text-white">CampusPool Coordination</h3>
            <p className="text-[11px] text-charcoal-500 dark:text-slate-400">Combine orders with nearby circles</p>
          </div>
        </div>
        <Badge variant="warning" size="sm" className="text-[10px] font-bold">
          {activePool ? 'Pool Active' : 'Ready'}
        </Badge>
      </div>

      {activePool ? (
        <div className="space-y-2.5 bg-orange-50/50 dark:bg-slate-800/60 p-3 rounded-xl border border-orange-200/40 dark:border-slate-700">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-charcoal-900 dark:text-white">{activePool.restaurant_name}</span>
            <span className="text-swiggy-orange font-black">Combined: {formatPaise(activePool.combined_subtotal_paise)}</span>
          </div>
          <p className="text-[11px] text-charcoal-600 dark:text-slate-300 flex items-center gap-1">
            <Users className="w-3 h-3 text-swiggy-orange" />
            <span>Participating: {circleName} & Hostel Dinner Crew (2 Circles)</span>
          </p>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
              Estimated Operational Savings: {formatPaise(activePool.estimated_savings_paise)}
            </span>
            <Button
              size="sm"
              onClick={() => setActivePool(null)}
              className="h-7 text-[10px] bg-swiggy-orange text-white font-bold"
            >
              Manage Pool
            </Button>
          </div>
        </div>
      ) : (
        <div className="text-center py-2 space-y-2">
          <p className="text-xs text-charcoal-500 dark:text-slate-400">
            No active CampusPool proposals for this meal window. Propose a coordinated session to unlock shared pickup efficiency.
          </p>
          <Button
            size="sm"
            onClick={handleCreateMockPool}
            className="w-full rounded-xl text-xs font-bold bg-swiggy-orange text-white hover:bg-swiggy-hover gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Propose CampusPool Session</span>
          </Button>
        </div>
      )}
    </div>
  );
}
