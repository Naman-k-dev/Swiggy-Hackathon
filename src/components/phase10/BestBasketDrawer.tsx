'use client';

import { useMemo, useState } from 'react';
import { ShoppingBasket, IndianRupee, Leaf, Users, CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';
import { getBestBasketOptions } from '@/lib/phase10/best-basket-engine';
import { formatPaise } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useApp } from '@/lib/store/demo-context';
import type { MemberMealPreference } from '@/types/circlematch';
import type { BestBasketOption } from '@/types/phase10';

const TYPE_LABEL: Record<BestBasketOption['recommendation_type'], string> = {
  lowest_cost: 'Lowest feasible cost',
  best_satisfaction: 'Best group match',
  balanced_equity: 'Best balance',
};

interface BestBasketDrawerProps {
  circleId?: string;
}

/**
 * Best Basket AI — comparison drawer over the deterministic CircleMatch engine.
 * Connects to actual Circle participants and current restaurant catalog when a
 * circleId is provided. Never replaces other members' cart choices without consent.
 */
export function BestBasketDrawer({ circleId }: BestBasketDrawerProps) {
  const { currentUser, restaurants, getCircleMembers, getUserCircles } = useApp();
  const [open, setOpen] = useState(false);
  const targetCircleId = circleId || getUserCircles()[0]?.id;
  const circleMembers = useMemo(
    () => (targetCircleId ? getCircleMembers(targetCircleId) : []),
    [targetCircleId, getCircleMembers]
  );

  const [groupSize, setGroupSize] = useState(() => Math.max(1, circleMembers.length || 2));
  const [budgetRupees, setBudgetRupees] = useState(() => String(Math.max(200, (currentUser.preferred_budget || 250) * Math.max(1, circleMembers.length || 2))));
  const [vegOnly, setVegOnly] = useState(() => currentUser.dietary_pref === 'VEG');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const budgetPaise = Math.max(0, (parseInt(budgetRupees, 10) || 0) * 100);

  const members = useMemo<MemberMealPreference[]>(() => {
    const effectiveCount = Math.max(1, groupSize);
    const perMember = budgetPaise > 0 ? Math.floor(budgetPaise / effectiveCount) : (currentUser.preferred_budget || 250) * 100;
    if (circleMembers.length > 0 && effectiveCount === circleMembers.length) {
      return circleMembers.map((cm, idx) => ({
        userId: cm.user_id,
        userName: cm.user_id === currentUser.id ? `${currentUser.full_name} (You)` : cm.profile?.full_name || `Member ${idx + 1}`,
        budgetPaise: cm.profile?.preferred_budget ? cm.profile.preferred_budget * 100 : perMember,
        dietaryPref: vegOnly ? 'VEG' : (cm.profile?.dietary_pref || 'BOTH'),
        cravings: [],
        hungerLevel: 'regular',
        exclusions: [],
        isReady: true,
      }));
    }
    return Array.from({ length: effectiveCount }, (_, i) => ({
      userId: i === 0 ? currentUser.id : `basket-member-${i + 1}`,
      userName: i === 0 ? `${currentUser.full_name} (You)` : `Member ${i + 1}`,
      budgetPaise: perMember,
      dietaryPref: vegOnly ? 'VEG' : 'BOTH',
      cravings: [],
      hungerLevel: 'regular',
      exclusions: [],
      isReady: true,
    }));
  }, [groupSize, budgetPaise, vegOnly, circleMembers, currentUser]);

  const result = useMemo(
    () => getBestBasketOptions(members, restaurants, budgetPaise || undefined),
    [members, restaurants, budgetPaise]
  );

  return (
    <div className="rounded-2xl border border-charcoal-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-charcoal-50 dark:hover:bg-slate-800 transition-colors"
      >
        <span className="flex items-center gap-2 font-bold text-sm text-charcoal-900 dark:text-white">
          <ShoppingBasket className="w-4 h-4 text-swiggy-orange" />
          Best Basket AI
          <Badge variant="orange" size="sm">Deterministic • CircleMatch</Badge>
        </span>
        <span className="text-xs font-bold text-swiggy-orange">{open ? 'Hide' : 'Compare baskets'}</span>
      </button>

      {open && (
        <div className="px-4 pb-4 pt-2 border-t border-charcoal-100 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs font-bold text-charcoal-500 dark:text-slate-400">
              Group size
              <span className="mt-1 flex items-center gap-1 rounded-lg border border-charcoal-200 dark:border-slate-700 px-2 py-1.5 bg-charcoal-50/60 dark:bg-slate-800">
                <Users className="w-3.5 h-3.5 text-charcoal-400" />
                <input
                  type="number" min={1} max={12} value={groupSize}
                  onChange={(e) => setGroupSize(Math.min(12, Math.max(1, parseInt(e.target.value, 10) || 1)))}
                  className="w-10 bg-transparent text-sm font-bold text-charcoal-900 dark:text-white focus:outline-none"
                  aria-label="Group size"
                />
              </span>
            </label>
            <label className="text-xs font-bold text-charcoal-500 dark:text-slate-400">
              Total budget
              <span className="mt-1 flex items-center gap-1 rounded-lg border border-charcoal-200 dark:border-slate-700 px-2 py-1.5 bg-charcoal-50/60 dark:bg-slate-800">
                <IndianRupee className="w-3.5 h-3.5 text-charcoal-400" />
                <input
                  type="number" min={0} step={10} value={budgetRupees}
                  onChange={(e) => setBudgetRupees(e.target.value)}
                  className="w-16 bg-transparent text-sm font-bold text-charcoal-900 dark:text-white focus:outline-none"
                  aria-label="Total group budget in rupees"
                />
              </span>
            </label>
            <button
              type="button"
              onClick={() => setVegOnly((v) => !v)}
              className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1.5 ${
                vegOnly
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-charcoal-200 dark:border-slate-700 text-charcoal-600 dark:text-slate-300'
              }`}
              aria-pressed={vegOnly}
            >
              <Leaf className="w-3.5 h-3.5" /> Veg only
            </button>
          </div>

          {result.options.length === 0 ? (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-3 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">No feasible basket fits ₹{budgetRupees} across {result.evaluatedCount} catalog restaurants.</p>
                {result.infeasibleReasons[0] && (
                  <p className="mt-1 opacity-90">{result.infeasibleReasons[0].restaurantName}: {result.infeasibleReasons[0].reasons.join(', ')}</p>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {result.options.map((opt) => {
                const chosen = selectedId === opt.id;
                return (
                  <div
                    key={opt.id}
                    className={`rounded-xl border p-3 transition-all ${
                      chosen
                        ? 'border-swiggy-orange bg-orange-50/50 dark:bg-orange-950/20'
                        : 'border-charcoal-100 dark:border-slate-800 bg-charcoal-50/40 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <Badge variant="orange" size="sm">{TYPE_LABEL[opt.recommendation_type]}</Badge>
                      <span className="text-xs font-extrabold text-charcoal-900 dark:text-white">{formatPaise(opt.total_paise)}</span>
                    </div>
                    <p className="font-bold text-sm text-charcoal-900 dark:text-white truncate">{opt.restaurant_name}</p>
                    <p className="text-[11px] text-charcoal-500 dark:text-slate-400 mt-0.5">
                      Match {opt.group_satisfaction_pct}% • Subtotal {formatPaise(opt.total_subtotal_paise)} + Delivery {formatPaise(opt.delivery_fee_paise)}
                    </p>
                    <ul className="mt-2 space-y-0.5 text-[11px] text-charcoal-600 dark:text-slate-300">
                      {opt.member_breakdowns.slice(0, 4).map((m) => (
                        <li key={m.user_id} className="flex justify-between gap-2">
                          <span className="truncate">{m.user_name}: {m.dish_name}</span>
                          <span className="font-semibold flex-shrink-0">{formatPaise(m.price_paise)}</span>
                        </li>
                      ))}
                    </ul>
                    <Button
                      size="sm"
                      variant={chosen ? 'primary' : 'outline'}
                      onClick={() => setSelectedId(chosen ? null : opt.id)}
                      className="w-full mt-2.5 text-xs gap-1"
                    >
                      {chosen ? <><CheckCircle2 className="w-3.5 h-3.5" /> Selected for review</> : <>Review proposal <ArrowRight className="w-3 h-3" /></>}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          <p className="text-[11px] text-charcoal-400 dark:text-slate-500">
            Catalog estimate only — not live Swiggy pricing. Reviewing a basket never modifies existing cart items without each member&apos;s confirmation.
          </p>
        </div>
      )}
    </div>
  );
}
