'use client';

import { useState, useMemo } from 'react';
import { Wallet, Plus, TrendingDown, CalendarDays, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatPaise } from '@/lib/utils';
import { FoodExpense, FoodBudgetConfig } from '@/types/phase10';
import { getWalletSummary } from '@/lib/phase10/wallet-engine';
import { useApp } from '@/lib/store/demo-context';

interface CampusWalletWidgetProps {
  userId: string;
}

const seedFor = (userId: string): FoodExpense[] => [
  { id: `exp-seed-1-${userId}`, user_id: userId, title: 'Campus Canteen Thali', category: 'Campus Canteen', amount_paise: 12000, date: new Date().toISOString(), is_verified_order: true, created_at: new Date().toISOString() },
  { id: `exp-seed-2-${userId}`, user_id: userId, title: 'Biryani Blast Group Share', category: 'Swiggy Order', amount_paise: 18500, date: new Date().toISOString(), is_verified_order: true, created_at: new Date().toISOString() },
  { id: `exp-seed-3-${userId}`, user_id: userId, title: 'Late Night Maggi (External)', category: 'Late Night Snack', amount_paise: 6000, date: new Date().toISOString(), is_verified_order: false, created_at: new Date().toISOString() },
];

export function CampusWalletWidget({ userId }: CampusWalletWidgetProps) {
  const { currentUser } = useApp();
  const [config, setConfig] = useState<FoodBudgetConfig>({
    user_id: userId,
    weekly_budget_paise: 120000,
    monthly_budget_paise: 400000,
    warning_threshold_pct: 80,
    updated_at: new Date().toISOString(),
  });
  const [expenses, setExpenses] = useState<FoodExpense[]>(() => seedFor(userId));
  const [newTitle, setNewTitle] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [budgetInputRupees, setBudgetInputRupees] = useState('4000');

  const summary = useMemo(() => getWalletSummary(expenses, config), [expenses, config]);
  const progress = Math.min(100, Math.round((summary.totalSpentPaise / Math.max(1, config.monthly_budget_paise)) * 100));

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseInt(newAmount, 10) * 100;
    if (!newTitle.trim() || !amt || amt <= 0) return;
    const exp: FoodExpense = {
      id: `exp-${Date.now()}`,
      user_id: userId,
      title: newTitle.trim(),
      category: 'External',
      amount_paise: amt,
      date: new Date().toISOString(),
      is_verified_order: false,
      created_at: new Date().toISOString(),
    };
    if (expenses.some((x) => x.id === exp.id)) return;
    setExpenses((prev) => [exp, ...prev]);
    setNewTitle(''); setNewAmount('');
  };

  const handleUpdateBudget = () => {
    const rupees = parseInt(budgetInputRupees, 10);
    if (!rupees || rupees <= 0) return;
    setConfig((prev) => ({ ...prev, monthly_budget_paise: rupees * 100, updated_at: new Date().toISOString() }));
  };

  return (
    <div className="rounded-2xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/40 flex items-center justify-center text-emerald-600 font-bold text-sm">
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-charcoal-900 dark:text-white">Campus Wallet — Food Budget Tracker</h3>
            <p className="text-[11px] text-charcoal-500 dark:text-slate-400">Private spending intelligence (not a stored-value wallet)</p>
          </div>
        </div>
        <Badge variant={summary.isOverWarningThreshold ? 'warning' : 'success'} size="sm" className="text-[10px] font-bold">
          {Math.round((summary.totalSpentPaise / Math.max(1, config.monthly_budget_paise)) * 100)}% Used
        </Badge>
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-charcoal-500 dark:text-slate-400">Monthly Budget: <b>{formatPaise(config.monthly_budget_paise)}</b></span>
          <span className="font-bold text-charcoal-900 dark:text-white">Spent: {formatPaise(summary.totalSpentPaise)}</span>
        </div>
        <div className="h-2.5 rounded-full bg-charcoal-100 dark:bg-slate-800 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-swiggy-orange to-emerald-500 transition-all" style={{ width: `${progress}%` }} />
        </div>
        <p className="text-[11px] text-charcoal-500 dark:text-slate-400 mt-1.5 flex flex-wrap gap-x-3">
          <span>Remaining: <b className="text-emerald-600 dark:text-emerald-400">{formatPaise(summary.remainingPaise)}</b></span>
          <span>Daily safe limit: <b>{formatPaise(summary.recommendedDailyLimitPaise)}</b> ({summary.daysRemaining}d left)</span>
          <span>Avg meal: <b>{formatPaise(summary.avgMealCostPaise)}</b></span>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <div className="bg-[#FAFAF8] dark:bg-slate-800 p-2.5 rounded-xl">
          <p className="text-charcoal-500 dark:text-slate-400 font-bold uppercase tracking-wide text-[9px]">Verified Orders</p>
          <p className="font-bold text-charcoal-900 dark:text-white">{formatPaise(summary.verifiedPaise)}</p>
        </div>
        <div className="bg-[#FAFAF8] dark:bg-slate-800 p-2.5 rounded-xl">
          <p className="text-charcoal-500 dark:text-slate-400 font-bold uppercase tracking-wide text-[9px]">Manual / External</p>
          <p className="font-bold text-charcoal-900 dark:text-white">{formatPaise(summary.manualPaise)}</p>
        </div>
      </div>

      <form onSubmit={handleAddExpense} className="flex gap-2">
        <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Expense title (e.g. Canteen Snack)" className="flex-1 px-3 py-2 text-xs rounded-xl border border-charcoal-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-charcoal-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-swiggy-orange" />
        <input value={newAmount} onChange={(e) => setNewAmount(e.target.value.replace(/[^0-9]/g, ''))} placeholder="₹" className="w-16 px-3 py-2 text-xs rounded-xl border border-charcoal-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-charcoal-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-swiggy-orange text-center" />
        <Button type="submit" size="sm" className="rounded-xl text-xs font-bold bg-swiggy-orange text-white gap-1"><Plus className="w-3.5 h-3.5" /> Add</Button>
      </form>

      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-charcoal-100 dark:border-slate-800">
        <span className="text-[10px] font-bold text-charcoal-500 dark:text-slate-400 flex items-center gap-1 mr-1"><ShieldCheck className="w-3 h-3 text-emerald-500" /> Monthly budget (₹):</span>
        <input value={budgetInputRupees} onChange={(e) => setBudgetInputRupees(e.target.value.replace(/[^0-9]/g, ''))} className="w-20 px-2 py-1 text-xs rounded-lg border border-charcoal-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-charcoal-900 dark:text-white" />
        <Button type="button" size="sm" onClick={handleUpdateBudget} className="h-6 text-[10px] px-2 rounded-lg bg-slate-900 dark:bg-white dark:text-slate-900 text-white font-bold">Update</Button>
        <span className="text-[10px] text-charcoal-400 dark:text-slate-500 ml-auto hidden sm:flex items-center gap-1"><TrendingDown className="w-3 h-3" /> Last 7d: {formatPaise(summary.weeklySpendPaise)}</span>
      </div>

      <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
        {expenses.slice(0, 5).map((exp) => (
          <div key={exp.id} className="flex items-center justify-between text-xs bg-charcoal-50/60 dark:bg-slate-800/60 px-2.5 py-1.5 rounded-lg">
            <span className="text-charcoal-700 dark:text-slate-200 truncate">{exp.title} {exp.is_verified_order && <span className="text-emerald-600 font-bold text-[9px]">• VERIFIED</span>}</span>
            <span className="font-bold text-charcoal-900 dark:text-white ml-2">{formatPaise(exp.amount_paise)}</span>
          </div>
        ))}
      </div>
      <p className="text-[9px] text-charcoal-400 dark:text-slate-500 flex items-center gap-1"><CalendarDays className="w-3 h-3" /> Demo seeded expenses are labelled verified only for illustration — never counted as real student spend in pilot analytics. For: {currentUser.full_name.split(' ')[0]}</p>
    </div>
  );
}
