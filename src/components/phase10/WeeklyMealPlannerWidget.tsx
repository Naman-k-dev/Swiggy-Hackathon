'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { CalendarDays, Lock, RefreshCw, ShoppingBag, IndianRupee, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatPaise } from '@/lib/utils';
import { useApp } from '@/lib/store/demo-context';
import { generateWeeklyPlanDeterministic, regenerateDay } from '@/lib/phase10/weekly-planner-engine';
import { WeeklyMealPlan } from '@/types/phase10';
import { fetchCloudWeeklyPlan, upsertCloudWeeklyPlan, awardCloudAchievement, isUuid } from '@/lib/supabase/cloud-sync';
import { readLocalP10, writeLocalP10, currentWeekStartIST } from '@/lib/phase10/persistence';

export function WeeklyMealPlannerWidget() {
  const { currentUser, restaurants, isDemoMode, getUserCircles, scheduleMealWindow } = useApp();
  const [weeklyBudgetRupees, setWeeklyBudgetRupees] = useState('1800');
  const [plan, setPlan] = useState<WeeklyMealPlan | null>(null);
  const [infeasible, setInfeasible] = useState<string[]>([]);
  const [expandedDay, setExpandedDay] = useState<string | null>('Monday');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const weekStart = useMemo(() => currentWeekStartIST(), []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const localPlan = readLocalP10<WeeklyMealPlan | null>(currentUser.id, `planner:${weekStart}`, isDemoMode, null);
      if (!isDemoMode && isUuid(currentUser.id)) {
        const cloud = await fetchCloudWeeklyPlan(currentUser.id, weekStart);
        if (!active) return;
        setPlan(cloud || localPlan);
      } else {
        setPlan(localPlan);
      }
    };
    load();
    return () => { active = false; };
  }, [currentUser.id, isDemoMode, weekStart]);

  const persistPlan = async (next: WeeklyMealPlan | null) => {
    writeLocalP10(currentUser.id, `planner:${weekStart}`, isDemoMode, next);
    if (next && !isDemoMode && isUuid(currentUser.id)) {
      await upsertCloudWeeklyPlan(next);
    }
  };

  const generate = async () => {
    const budgetPaise = parseInt(weeklyBudgetRupees, 10) * 100;
    const locked = plan?.items.filter((i) => i.is_locked) || [];
    const res = generateWeeklyPlanDeterministic(currentUser, restaurants, budgetPaise || 0, undefined, locked);
    if (res.plan) {
      const tagged: WeeklyMealPlan = {
        ...res.plan,
        items: res.plan.items.map((it) => ({
          ...it,
          price_source: isDemoMode ? 'demo_catalog' : 'verified_catalog',
        })),
      };
      setPlan(tagged);
      setInfeasible([]);
      await persistPlan(tagged);
      if (!isDemoMode && isUuid(currentUser.id)) {
        await awardCloudAchievement(currentUser.id, 'weekly_planner', `weekly_planner_${currentUser.id}`);
      }
    } else {
      setInfeasible(res.infeasibleReasons);
      setPlan(null);
    }
  };

  const handleRegenerateDay = async (day: WeeklyMealPlan['items'][0]['day']) => {
    if (!plan) return;
    const updated = regenerateDay(plan, day, restaurants, currentUser);
    setPlan(updated);
    await persistPlan(updated);
  };

  const toggleLock = async (day: string, meal: string) => {
    if (!plan) return;
    const items = plan.items.map((it) => (it.day === day && it.meal_type === meal ? { ...it, is_locked: !it.is_locked } : it));
    const updated = { ...plan, items, updated_at: new Date().toISOString() };
    setPlan(updated);
    await persistPlan(updated);
  };

  const handleAddToMealWindow = (day: string) => {
    const circles = getUserCircles();
    if (circles.length === 0) {
      setSavedNotice('Join or create a Circle first to schedule a meal window.');
      return;
    }
    const targetCircle = circles[0];
    scheduleMealWindow({
      circleId: targetCircle.id,
      mealType: 'Lunch',
      title: `${day} Planned Meal (${targetCircle.name})`,
      targetTime: '13:00',
      cutoffMinutesBefore: 30,
      recurrence: 'weekdays',
      restaurantId: restaurants[0]?.id || 'rest-1',
      pickupPoint: 'Main Gate Pickup Hub',
      startSessionImmediately: false,
    });
    setSavedNotice(`Added ${day} meal window to ${targetCircle.name}.`);
  };

  const handleClearPlan = async () => {
    setPlan(null);
    setInfeasible([]);
    await persistPlan(null);
  };

  const daysGrouped = useMemo(() => {
    if (!plan) return [];
    const map = new Map<string, WeeklyMealPlan['items']>();
    plan.items.forEach((it) => { if (!map.has(it.day)) map.set(it.day, []); map.get(it.day)!.push(it); });
    return [...map.entries()];
  }, [plan]);

  return (
    <div className="rounded-2xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-violet-100 dark:bg-violet-950/40 flex items-center justify-center text-violet-600"><CalendarDays className="w-4 h-4" /></div>
          <div>
            <h3 className="font-bold text-sm text-charcoal-900 dark:text-white">AI Weekly Meal Planner</h3>
            <p className="text-[11px] text-charcoal-500 dark:text-slate-400">
              Deterministic • Budget-checked • {isDemoMode ? 'Demo catalog prices' : 'Saved to your account'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-bold text-charcoal-500 dark:text-slate-400">Week budget ₹</span>
          <input value={weeklyBudgetRupees} onChange={(e) => setWeeklyBudgetRupees(e.target.value.replace(/[^0-9]/g, ''))} className="w-16 px-2 py-1 text-xs rounded-lg border border-charcoal-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-charcoal-900 dark:text-white" aria-label="Weekly budget rupees" />
          <Button size="sm" onClick={generate} className="h-7 text-[11px] font-bold bg-swiggy-orange text-white rounded-lg gap-1"><RefreshCw className="w-3 h-3" /> Generate</Button>
          {plan && (
            <Button size="sm" variant="outline" onClick={handleClearPlan} className="h-7 w-7 p-0 rounded-lg text-red-500" aria-label="Clear weekly plan"><Trash2 className="w-3 h-3" /></Button>
          )}
        </div>
      </div>

      {savedNotice && (
        <p className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 rounded-lg">{savedNotice}</p>
      )}

      {infeasible.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-3 text-xs text-amber-800 dark:text-amber-300">{infeasible.join(' ')}</div>
      )}

      {!plan && infeasible.length === 0 && (
        <p className="text-xs text-charcoal-500 dark:text-slate-400 text-center py-3">Set a weekly budget and generate a 7-day plan. Locked meals stay fixed when you regenerate.</p>
      )}

      {plan && (
        <>
          <div className="flex items-center justify-between bg-emerald-50/70 dark:bg-slate-800 px-3 py-2 rounded-xl text-xs">
            <span className="font-bold text-charcoal-900 dark:text-white flex items-center gap-1"><IndianRupee className="w-3.5 h-3.5 text-emerald-600" /> Estimated week: {formatPaise(plan.total_estimated_paise)}</span>
            <span className="text-charcoal-500 dark:text-slate-400">Budget: ₹{weeklyBudgetRupees} • {plan.items.filter((i) => i.is_locked).length} locked</span>
          </div>
          <div className="space-y-1.5">
            {daysGrouped.map(([day, items]) => (
              <div key={day} className="border border-charcoal-100 dark:border-slate-800 rounded-xl overflow-hidden">
                <button onClick={() => setExpandedDay(expandedDay === day ? null : day)} className="w-full flex items-center justify-between px-3 py-2 bg-charcoal-50/60 dark:bg-slate-800/60 text-xs font-bold text-charcoal-900 dark:text-white" aria-expanded={expandedDay === day}>
                  <span>{day}</span>
                  <span className="text-charcoal-500 dark:text-slate-400 font-medium">{formatPaise(items.reduce((s, i) => s + i.estimated_price_paise, 0))} • {items.length} meals</span>
                </button>
                {expandedDay === day && (
                  <div className="divide-y divide-charcoal-100 dark:divide-slate-800">
                    {items.map((it) => (
                      <div key={`${it.day}-${it.meal_type}`} className="flex items-center gap-2 px-3 py-2 text-xs">
                        <Badge variant={it.is_veg ? 'success' : 'warning'} size="sm" className="text-[9px]">{it.meal_type}</Badge>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-charcoal-900 dark:text-white truncate">{it.dish_name}</p>
                          <p className="text-[10px] text-charcoal-400 truncate">{it.restaurant_name} • {formatPaise(it.estimated_price_paise)} ({it.price_source === 'verified_catalog' ? 'Catalog' : 'Demo estimate'})</p>
                        </div>
                        <button onClick={() => toggleLock(it.day, it.meal_type)} className={`p-1.5 rounded-lg ${it.is_locked ? 'bg-swiggy-orange text-white' : 'bg-charcoal-100 dark:bg-slate-800 text-charcoal-500'}`} aria-label={it.is_locked ? 'Unlock meal' : 'Lock meal'}><Lock className="w-3 h-3" /></button>
                      </div>
                    ))}
                    <div className="px-3 py-2 flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => handleRegenerateDay(day as WeeklyMealPlan['items'][0]['day'])} className="h-7 text-[10px] rounded-lg gap-1"><RefreshCw className="w-3 h-3" /> Regenerate day</Button>
                      <Button size="sm" variant="outline" onClick={() => handleAddToMealWindow(day)} className="h-7 text-[10px] rounded-lg gap-1"><ShoppingBag className="w-3 h-3" /> Add to meal window</Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
