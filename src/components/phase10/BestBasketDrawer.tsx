'use client';

import { useMemo, useState } from 'react';
import { ShoppingBasket, IndianRupee, Leaf, Users, CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';
import { DEMO_RESTAURANTS } from '@/lib/data/mock-restaurants';
import { getBestBasketOptions } from '@/lib/phase10/best-basket-engine';
import { formatPaise } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { MemberMealPreference } from '@/types/circlematch';
import type { BestBasketOption } from '@/types/phase10';

const TYPE_LABEL: Record<BestBasketOption['recommendation_type'], string> = {
  lowest_cost: 'Lowest feasible cost',
  best_satisfaction: 'Best group match',
  balanced_equity: 'Best balance',
};

/**
 * Best Basket AI — comparison drawer over the deterministic CircleMatch engine.
 * Selecting an option produces a reviewable proposal only; it never replaces
 * other members' cart choices without their consent.
 */
export function BestBasketDrawer() {
  const [open, setOpen] = useState(false);
  const [groupSize, setGroupSize] = useState(4);
  const [budgetRupees, setBudgetRupees] = useState('600');
  const [vegOnly, setVegOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const budgetPaise = Math.max(0, (parseInt(budgetRupees, 10) || 0) * 100);

  const members = useMemo<MemberMealPreference[]>(() => {
    const perMember = groupSize > 0 && budgetPaise > 0 ? Math.floor(budgetPaise / groupSize) : 25000;
    return Array.from({ length: groupSize }, (_, i) => ({
      userId: `basket-member-${i + 1}`,
      userName: i === 0 ? 'You' : `Member ${i + 1}`,
      budgetPaise: perMember,
      dietaryPref: vegOnly ? 'VEG' : 'BOTH',
      cravings: [],
      hungerLevel: 'regular',
      exclusions: [],
      isReady: true,
    }));
  }, [groupSize, budgetPaise, vegOnly]);

  const result = useMemo(
    () => getBestBasketOptions(members, DEMO_RESTAURANTS, budgetPaise || undefined),
    [members, budgetPaise]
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
            <label className="flex items-center gap-1.5 text-xs font-bold text-charcoal-600 dark:text-slate-300 pb-2 cursor-pointer">
              <input type="checkbox" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} className="accent-green-600 w-4 h-4" />
              <Leaf className="w-3.5 h-3.5 text-green-600" /> Vegetarian only
            </label>
          </div>

          <p className="text-[11px] text-charcoal-400 dark:text-slate-500">
            Compared {result.evaluatedCount} restaurants ({result.feasibleCount} feasible) using the same deterministic engine as CircleMatch.
            Fees on the demo catalog: free above ₹400, else ₹30 — totals below reflect that, but treat as an estimate vs live prices.
          </p>

          {result.options.length === 0 ? (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3 py-2.5 flex gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                No basket fits ₹{(budgetPaise / 100).toFixed(0)} for {groupSize} people{vegOnly ? ' (vegetarian)' : ''}. Raise the total budget to ~₹{Math.ceil(groupSize * 150)} or turn off vegetarian-only.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {result.options.map((o) => (
                <article
                  key={o.id}
                  className={`rounded-xl border px-3 py-3 ${selectedId === o.id ? 'border-swiggy-orange bg-orange-50/50 dark:bg-orange-950/20' : 'border-charcoal-200 dark:border-slate-700 bg-charcoal-50/40 dark:bg-slate-800/50'}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-charcoal-900 dark:text-white">{o.restaurant_name}</span>
                      <Badge variant={o.recommendation_type === 'lowest_cost' ? 'success' : o.recommendation_type === 'best_satisfaction' ? 'orange' : 'default'} size="sm">
                        {TYPE_LABEL[o.recommendation_type]}
                      </Badge>
                    </div>
                    <span className="text-sm font-extrabold text-charcoal-900 dark:text-white">{formatPaise(o.total_paise)}</span>
                  </div>
                  <p className="text-[11px] text-charcoal-500 dark:text-slate-400 mt-1">
                    Satisfaction {o.group_satisfaction_pct}% • Fairness {o.fairness_score_pct}% • Subtotal {formatPaise(o.total_subtotal_paise)}
                    {o.delivery_fee_paise > 0 ? ` + delivery ${formatPaise(o.delivery_fee_paise)}` : ' • free delivery on demo catalog'}
                  </p>
                  <ul className="mt-1.5 space-y-0.5">
                    {o.member_breakdowns.map((m) => (
                      <li key={m.user_id} className="text-xs text-charcoal-600 dark:text-slate-300 flex justify-between gap-2">
                        <span><b>{m.user_name}</b> — {m.dish_name}</span>
                        <span className="font-bold">{formatPaise(m.price_paise)}</span>
                      </li>
                    ))}
                  </ul>
                  {selectedId === o.id ? (
                    <p className="mt-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Proposal ready — apply it from your Circle&apos;s Order Rescue / cart review so every member confirms first.
                    </p>
                  ) : (
                    <Button size="sm" variant="soft" className="mt-2 rounded-lg" onClick={() => setSelectedId(o.id)}>
                      Propose this basket <ArrowRight className="w-3.5 h-3.5 ml-1" />
                    </Button>
                  )}
                </article>
              ))}
            </div>
          )}

          <p className="text-[10px] text-charcoal-400 dark:text-slate-500 leading-relaxed">
            Best Basket never replaces another member&apos;s dish without consent, never invents discounts, and compares menu subtotals when fees are unknown.
            One restaurant per session is preserved.
          </p>
        </div>
      )}
    </div>
  );
}
