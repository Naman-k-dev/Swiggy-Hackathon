'use client';

import React, { useState, useEffect } from 'react';
import { Leaf, Award, Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useApp } from '@/lib/store/demo-context';
import { getNutritionInsight, filterByNutrition, varietyDistribution } from '@/lib/phase10/nutrition-engine';
import { REWARD_DEFINITIONS, totalVirtualPoints } from '@/lib/phase10/rewards-engine';
import { RewardAchievement, NutritionPreferences } from '@/types/phase10';
import {
  fetchCloudNutritionPrefs,
  upsertCloudNutritionPrefs,
  fetchCloudRewards,
  isUuid,
} from '@/lib/supabase/cloud-sync';
import { readLocalP10, writeLocalP10 } from '@/lib/phase10/persistence';

export function NutritionAndRewardsWidget() {
  const { currentUser, restaurants, isDemoMode, getUserCircles, demoOrders } = useApp();
  const [highProteinOnly, setHighProteinOnly] = useState(false);
  const [avoidText, setAvoidText] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [achievements, setAchievements] = useState<RewardAchievement[]>([]);
  const [prefs, setPrefs] = useState<NutritionPreferences>({
    user_id: currentUser.id,
    prefer_high_protein: false,
    prefer_low_calorie: false,
    avoid_ingredients: [],
    updated_at: new Date().toISOString(),
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      const localPrefs = readLocalP10<NutritionPreferences | null>(currentUser.id, 'nutrition', isDemoMode, null);
      if (!isDemoMode && isUuid(currentUser.id)) {
        const [cloudPrefs, cloudRewards] = await Promise.all([
          fetchCloudNutritionPrefs(currentUser.id),
          fetchCloudRewards(currentUser.id),
        ]);
        if (!active) return;
        const p = cloudPrefs || localPrefs;
        if (p) {
          setPrefs(p);
          setHighProteinOnly(p.prefer_high_protein);
          setAvoidText(p.avoid_ingredients.join(', '));
        }
        // Real accounts only display genuine earned achievements (never seeded samples).
        setAchievements(cloudRewards);
      } else {
        if (localPrefs) {
          setPrefs(localPrefs);
          setHighProteinOnly(localPrefs.prefer_high_protein);
          setAvoidText(localPrefs.avoid_ingredients.join(', '));
        }
        // In demo mode, derive achievements from actual demo actions rather than unconditional seeds.
        const derived: RewardAchievement[] = [];
        if (getUserCircles().length > 0) {
          const def = REWARD_DEFINITIONS.find((d) => d.badge_id === 'first_circle')!;
          derived.push({ id: `ach-circle-${currentUser.id}`, user_id: currentUser.id, ...def, earned_at: new Date().toISOString() });
        }
        if (demoOrders.length > 0) {
          const def = REWARD_DEFINITIONS.find((d) => d.badge_id === 'first_simulated_order')!;
          derived.push({ id: `ach-order-${currentUser.id}`, user_id: currentUser.id, ...def, earned_at: new Date().toISOString() });
        }
        setAchievements(derived);
      }
    };
    load();
    return () => { active = false; };
  }, [currentUser.id, isDemoMode, getUserCircles, demoOrders.length]);

  const allItems = restaurants.flatMap((r) => r.menu_categories.flatMap((c) => c.items));
  const filtered = filterByNutrition(allItems, {
    highProteinOnly,
    avoidIngredients: avoidText.split(',').map((s) => s.trim()).filter(Boolean),
  });
  const dist = varietyDistribution(allItems);

  const savePrefs = async () => {
    const nextPrefs: NutritionPreferences = {
      ...prefs,
      user_id: currentUser.id,
      prefer_high_protein: highProteinOnly,
      avoid_ingredients: avoidText.split(',').map((s) => s.trim()).filter(Boolean),
      updated_at: new Date().toISOString(),
    };
    setPrefs(nextPrefs);
    writeLocalP10(currentUser.id, 'nutrition', isDemoMode, nextPrefs);
    if (!isDemoMode && isUuid(currentUser.id)) {
      await upsertCloudNutritionPrefs(nextPrefs);
    }
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/40 flex items-center justify-center text-emerald-600"><Leaf className="w-4 h-4" /></div>
          <div><h3 className="font-bold text-sm text-charcoal-900 dark:text-white">Nutrition Insights</h3><p className="text-[11px] text-charcoal-500 dark:text-slate-400">Transparent labels • No invented calories</p></div>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <label className="flex items-center gap-1.5 text-xs font-bold text-charcoal-700 dark:text-slate-200">
            <input type="checkbox" checked={highProteinOnly} onChange={(e) => setHighProteinOnly(e.target.checked)} className="accent-[#FC8019] w-4 h-4" /> Protein-rich hints only
          </label>
          <input value={avoidText} onChange={(e) => setAvoidText(e.target.value)} placeholder="Avoid ingredients (comma separated)" className="flex-1 min-w-[160px] px-3 py-1.5 text-xs rounded-lg border border-charcoal-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-charcoal-900 dark:text-white" />
          <Button size="sm" onClick={savePrefs} className="h-7 text-[11px] font-bold bg-slate-900 dark:bg-white dark:text-slate-900 text-white rounded-lg">
            {savedNotice ? 'Saved!' : 'Save prefs'}
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(dist).map(([cat, count]) => <Badge key={cat} variant="outline" size="sm" className="text-[10px]">{cat}: {count}</Badge>)}
        </div>
        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
          {filtered.slice(0, 8).map((item) => {
            const ins = getNutritionInsight(item);
            return (
              <div key={item.id} className="flex items-center gap-2 text-xs bg-charcoal-50/60 dark:bg-slate-800 px-2.5 py-1.5 rounded-lg">
                <span className={`w-2 h-2 rounded-sm flex-shrink-0 ${ins.is_veg ? 'bg-emerald-500' : 'bg-red-500'}`} />
                <span className="font-semibold text-charcoal-800 dark:text-slate-100 truncate flex-1">{ins.item_name}</span>
                {ins.protein_rich_hint && <Badge variant="success" size="sm" className="text-[8px]">PROTEIN HINT</Badge>}
                <Badge variant={ins.source === 'unknown' ? 'warning' : 'outline'} size="sm" className="text-[8px] uppercase">{ins.source === 'unknown' ? 'Nutrition unknown' : 'Catalog tag'}</Badge>
              </div>
            );
          })}
        </div>
        <p className="text-[10px] text-charcoal-400 dark:text-slate-500 flex gap-1"><Info className="w-3 h-3 flex-shrink-0 mt-0.5" /> We never invent calories/macros. “Unknown” means the restaurant has not supplied verified nutrition. Hard dietary (veg) rules are never overridden.</p>
      </div>

      <div className="rounded-2xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/40 flex items-center justify-center text-amber-600"><Award className="w-4 h-4" /></div>
            <div><h3 className="font-bold text-sm text-charcoal-900 dark:text-white">Circle Rewards</h3><p className="text-[11px] text-charcoal-500 dark:text-slate-400">Virtual non-financial achievements • Zero monetary value</p></div>
          </div>
          <Badge variant="warning" size="sm" className="text-[10px] font-bold">{totalVirtualPoints(achievements)} pts</Badge>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {REWARD_DEFINITIONS.map((def) => {
            const earned = achievements.some((a) => a.badge_id === def.badge_id);
            return (
              <div key={def.badge_id} className={`p-2.5 rounded-xl text-xs ${earned ? 'bg-amber-50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40' : 'bg-charcoal-50/60 dark:bg-slate-800 opacity-60'}`}>
                <p className="text-lg">{def.icon}</p>
                <p className="font-bold text-charcoal-900 dark:text-white">{def.title}</p>
                <p className="text-[10px] text-charcoal-500 dark:text-slate-400">{def.description}</p>
                {earned && <p className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 mt-1">EARNED</p>}
              </div>
            );
          })}
        </div>
        <p className="text-[10px] text-charcoal-400 dark:text-slate-500">Rewards celebrate coordination and participation — not spending. No Swiggy One benefits, coupons or cashback are implied.</p>
      </div>
    </div>
  );
}
