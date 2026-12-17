'use client';

import { useState, useMemo, useEffect } from 'react';
import { Wallet, Plus, TrendingDown, CalendarDays, ShieldCheck, Trash2, RotateCcw, Pencil, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatPaise } from '@/lib/utils';
import { FoodExpense, FoodBudgetConfig } from '@/types/phase10';
import { getWalletSummary } from '@/lib/phase10/wallet-engine';
import { useApp } from '@/lib/store/demo-context';
import {
  fetchCloudWallet,
  upsertCloudFoodBudget,
  upsertCloudFoodExpense,
  deleteCloudFoodExpense,
  awardCloudAchievement,
  isUuid,
} from '@/lib/supabase/cloud-sync';
import { readLocalP10, writeLocalP10, demoSeedExpenses, todayIST } from '@/lib/phase10/persistence';

interface CampusWalletWidgetProps {
  userId: string;
}

export function CampusWalletWidget({ userId }: CampusWalletWidgetProps) {
  const { isDemoMode } = useApp();
  const defaultConfig: FoodBudgetConfig = {
    user_id: userId,
    weekly_budget_paise: 120000,
    monthly_budget_paise: 400000,
    warning_threshold_pct: 80,
    updated_at: new Date().toISOString(),
  };

  const [config, setConfig] = useState<FoodBudgetConfig>(defaultConfig);
  const [expenses, setExpenses] = useState<FoodExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTitle, setNewTitle] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newCategory, setNewCategory] = useState<FoodExpense['category']>('External');
  const [budgetInputRupees, setBudgetInputRupees] = useState('4000');
  const [weeklyInputRupees, setWeeklyInputRupees] = useState('1200');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [showManage, setShowManage] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const localWallet = readLocalP10<{ config?: FoodBudgetConfig; expenses?: FoodExpense[] }>(
        userId,
        'wallet',
        isDemoMode,
        {}
      );
      if (!isDemoMode && isUuid(userId)) {
        const cloud = await fetchCloudWallet(userId);
        if (!active) return;
        const cfg = cloud.config || localWallet.config || defaultConfig;
        // Real accounts start with an honest empty state if no cloud or local records exist.
        const exps = cloud.expenses.length > 0 ? cloud.expenses : (localWallet.expenses || []);
        setConfig(cfg);
        setExpenses(exps);
        setBudgetInputRupees(String(Math.round(cfg.monthly_budget_paise / 100)));
        setWeeklyInputRupees(String(Math.round(cfg.weekly_budget_paise / 100)));
      } else {
        const cfg = localWallet.config || defaultConfig;
        const exps = localWallet.expenses ?? (isDemoMode ? demoSeedExpenses(userId) : []);
        setConfig(cfg);
        setExpenses(exps);
        setBudgetInputRupees(String(Math.round(cfg.monthly_budget_paise / 100)));
        setWeeklyInputRupees(String(Math.round(cfg.weekly_budget_paise / 100)));
      }
      if (active) setLoading(false);
    };
    load();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, isDemoMode]);

  const persistLocal = (nextConfig: FoodBudgetConfig, nextExpenses: FoodExpense[]) => {
    writeLocalP10(userId, 'wallet', isDemoMode, { config: nextConfig, expenses: nextExpenses });
  };

  const activeExpenses = useMemo(() => expenses.filter((e) => !e.is_refunded), [expenses]);
  const summary = useMemo(() => getWalletSummary(activeExpenses, config), [activeExpenses, config]);
  const progress = config.monthly_budget_paise > 0
    ? Math.min(100, Math.round((summary.totalSpentPaise / config.monthly_budget_paise) * 100))
    : 0;

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const rupees = parseInt(newAmount, 10);
    const amt = rupees * 100;
    if (!newTitle.trim() || !amt || amt <= 0) return;
    const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `exp-${Date.now()}`;
    const exp: FoodExpense = {
      id,
      user_id: userId,
      title: newTitle.trim().slice(0, 120),
      category: newCategory,
      amount_paise: amt,
      date: todayIST(),
      is_verified_order: false,
      is_refunded: false,
      created_at: new Date().toISOString(),
    };
    const next = [exp, ...expenses];
    setExpenses(next);
    persistLocal(config, next);
    setNewTitle('');
    setNewAmount('');
    if (!isDemoMode && isUuid(userId)) {
      await upsertCloudFoodExpense(exp);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    const next = expenses.filter((x) => x.id !== id);
    setExpenses(next);
    persistLocal(config, next);
    if (!isDemoMode && isUuid(userId)) {
      await deleteCloudFoodExpense(id, userId);
    }
  };

  const handleToggleRefund = async (exp: FoodExpense) => {
    const updated: FoodExpense = { ...exp, is_refunded: !exp.is_refunded };
    const next = expenses.map((x) => (x.id === exp.id ? updated : x));
    setExpenses(next);
    persistLocal(config, next);
    if (!isDemoMode && isUuid(userId)) {
      await upsertCloudFoodExpense(updated);
    }
  };

  const handleSaveEdit = async (exp: FoodExpense) => {
    const amt = (parseInt(editAmount, 10) || 0) * 100;
    if (!editTitle.trim() || amt <= 0) return;
    const updated: FoodExpense = { ...exp, title: editTitle.trim().slice(0, 120), amount_paise: amt };
    const next = expenses.map((x) => (x.id === exp.id ? updated : x));
    setExpenses(next);
    persistLocal(config, next);
    setEditingId(null);
    if (!isDemoMode && isUuid(userId)) {
      await upsertCloudFoodExpense(updated);
    }
  };

  const handleUpdateBudget = async () => {
    const monthlyRupees = parseInt(budgetInputRupees, 10);
    const weeklyRupees = parseInt(weeklyInputRupees, 10);
    if (isNaN(monthlyRupees) || monthlyRupees < 0 || isNaN(weeklyRupees) || weeklyRupees < 0) return;
    const nextConfig: FoodBudgetConfig = {
      ...config,
      monthly_budget_paise: monthlyRupees * 100,
      weekly_budget_paise: weeklyRupees * 100,
      updated_at: new Date().toISOString(),
    };
    setConfig(nextConfig);
    persistLocal(nextConfig, expenses);
    if (!isDemoMode && isUuid(userId)) {
      await upsertCloudFoodBudget(nextConfig);
      await awardCloudAchievement(userId, 'budget_set', `budget_set_${userId}`);
    }
  };

  return (
    <div className="rounded-3xl glass-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-charcoal-900 dark:text-white">Food Budget</h3>
            <p className="text-[11px] text-charcoal-500 dark:text-zinc-400">
              {formatPaise(summary.remainingPaise)} left this month
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={summary.isOverWarningThreshold ? 'warning' : 'success'} size="sm" className="text-[10px] font-bold">
            {progress}% Used
          </Badge>
          <button
            type="button"
            onClick={() => setShowManage((v) => !v)}
            className="text-[11px] font-bold px-2.5 py-1 rounded-full glass-pill text-charcoal-700 dark:text-zinc-200 hover:text-swiggy-orange transition-colors"
          >
            {showManage ? 'Done' : '+ Log'}
          </button>
        </div>
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1.5">
          <span className="text-charcoal-500 dark:text-zinc-400">Budget: <b>{formatPaise(config.monthly_budget_paise)}</b></span>
          <span className="font-bold text-charcoal-900 dark:text-white">Spent: {formatPaise(summary.totalSpentPaise)}</span>
        </div>
        <div className="h-2 rounded-full bg-charcoal-100 dark:bg-white/10 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-swiggy-orange to-emerald-500 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {showManage && (
        <div className="space-y-3 pt-1 border-t border-charcoal-100/80 dark:border-white/10">
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="bg-white/60 dark:bg-white/[0.04] border border-charcoal-200/50 dark:border-white/10 p-2.5 rounded-2xl">
              <p className="text-charcoal-500 dark:text-zinc-400 font-bold uppercase tracking-wide text-[9px]">Verified Orders</p>
              <p className="font-bold text-charcoal-900 dark:text-white mt-0.5">{formatPaise(summary.verifiedPaise)}</p>
            </div>
            <div className="bg-white/60 dark:bg-white/[0.04] border border-charcoal-200/50 dark:border-white/10 p-2.5 rounded-2xl">
              <p className="text-charcoal-500 dark:text-zinc-400 font-bold uppercase tracking-wide text-[9px]">Manual / External</p>
              <p className="font-bold text-charcoal-900 dark:text-white mt-0.5">{formatPaise(summary.manualPaise)}</p>
            </div>
          </div>

          <form onSubmit={handleAddExpense} className="flex flex-wrap gap-2">
            <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Expense title" className="flex-1 min-w-[120px] px-3 py-2 text-xs rounded-xl border border-charcoal-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-charcoal-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-swiggy-orange" />
            <select value={newCategory} onChange={(e) => setNewCategory(e.target.value as FoodExpense['category'])} aria-label="Expense category" className="px-2 py-2 text-xs rounded-xl border border-charcoal-200/80 dark:border-white/10 bg-white/70 dark:bg-zinc-900 text-charcoal-900 dark:text-white">
              <option value="External">External</option>
              <option value="Campus Canteen">Canteen</option>
              <option value="Mess">Mess</option>
              <option value="Late Night Snack">Late Night</option>
              <option value="Swiggy Order">Swiggy</option>
            </select>
            <input value={newAmount} onChange={(e) => setNewAmount(e.target.value.replace(/[^0-9]/g, ''))} placeholder="₹" className="w-16 px-3 py-2 text-xs rounded-xl border border-charcoal-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-charcoal-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-swiggy-orange text-center" />
            <Button type="submit" size="sm" className="rounded-xl text-xs font-bold bg-swiggy-orange text-white gap-1"><Plus className="w-3.5 h-3.5" /> Add</Button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[10px] font-bold text-charcoal-500 dark:text-zinc-400 flex items-center gap-1 mr-1"><ShieldCheck className="w-3 h-3 text-emerald-500" /> Monthly (₹):</span>
            <input value={budgetInputRupees} onChange={(e) => setBudgetInputRupees(e.target.value.replace(/[^0-9]/g, ''))} className="w-16 px-2 py-1 text-xs rounded-lg border border-charcoal-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-charcoal-900 dark:text-white" aria-label="Monthly budget rupees" />
            <span className="text-[10px] font-bold text-charcoal-500 dark:text-zinc-400 ml-1">Weekly (₹):</span>
            <input value={weeklyInputRupees} onChange={(e) => setWeeklyInputRupees(e.target.value.replace(/[^0-9]/g, ''))} className="w-16 px-2 py-1 text-xs rounded-lg border border-charcoal-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-charcoal-900 dark:text-white" aria-label="Weekly budget rupees" />
            <Button type="button" size="sm" onClick={handleUpdateBudget} className="h-6 text-[10px] px-2.5 rounded-lg bg-charcoal-900 dark:bg-white dark:text-charcoal-900 text-white font-bold">Save</Button>
            <span className="text-[10px] text-charcoal-400 dark:text-zinc-500 ml-auto hidden sm:flex items-center gap-1"><TrendingDown className="w-3 h-3" /> 7d: {formatPaise(summary.weeklySpendPaise)}</span>
          </div>
        </div>
      )}

      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
        {loading ? (
          <p className="text-[11px] text-charcoal-400 py-2">Loading...</p>
        ) : expenses.length === 0 ? (
          <p className="text-[11px] text-charcoal-400 dark:text-zinc-500 py-1 text-center">
            No expenses yet. Click + Log to add one.
          </p>
        ) : (
          expenses.slice(0, showManage ? expenses.length : 3).map((exp) => (
            <div key={exp.id} className={`flex items-center justify-between gap-2 text-xs py-2 px-3 rounded-xl bg-white/60 dark:bg-white/[0.04] border border-charcoal-200/40 dark:border-white/[0.06] ${exp.is_refunded ? 'opacity-50 line-through' : ''}`}>
              {editingId === exp.id ? (
                <div className="flex items-center gap-1.5 flex-1">
                  <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="flex-1 px-2 py-0.5 text-xs rounded border border-charcoal-200 dark:border-white/15 bg-white dark:bg-zinc-900" />
                  <input value={editAmount} onChange={(e) => setEditAmount(e.target.value.replace(/[^0-9]/g, ''))} className="w-14 px-2 py-0.5 text-xs rounded border border-charcoal-200 dark:border-white/15 bg-white dark:bg-zinc-900 text-center" />
                  <button type="button" onClick={() => handleSaveEdit(exp)} className="text-emerald-600 p-1" aria-label="Save expense"><Check className="w-3.5 h-3.5" /></button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2 min-w-0">
                    <CalendarDays className="w-3.5 h-3.5 text-charcoal-400 dark:text-zinc-500 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold text-charcoal-800 dark:text-zinc-200 truncate">{exp.title}</p>
                      <p className="text-[10px] text-charcoal-400 dark:text-zinc-500">
                        {exp.category}{exp.is_refunded ? ' • Refunded' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <span className="font-bold text-charcoal-900 dark:text-white">{formatPaise(exp.amount_paise)}</span>
                    {showManage && (
                      <>
                        <button type="button" onClick={() => { setEditingId(exp.id); setEditTitle(exp.title); setEditAmount(String(Math.round(exp.amount_paise / 100))); }} className="text-charcoal-400 hover:text-charcoal-700 dark:hover:text-white p-0.5" aria-label="Edit expense"><Pencil className="w-3 h-3" /></button>
                        <button type="button" onClick={() => handleToggleRefund(exp)} className="text-amber-500 hover:text-amber-400 p-0.5" title="Mark refunded / cancelled" aria-label="Toggle refund"><RotateCcw className="w-3 h-3" /></button>
                        <button type="button" onClick={() => handleDeleteExpense(exp.id)} className="text-red-500 hover:text-red-400 p-0.5" aria-label="Delete expense"><Trash2 className="w-3 h-3" /></button>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
