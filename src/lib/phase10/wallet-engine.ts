import { FoodExpense, FoodBudgetConfig } from '@/types/phase10';

/** Coerce an untrusted amount to a safe, non-negative integer paise value. */
function safePaise(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0;
}

/** Parse an expense date; returns null for invalid input instead of poisoning filters with NaN comparisons. */
function expenseDate(e: FoodExpense): Date | null {
  const t = Date.parse(e.date);
  return Number.isFinite(t) ? new Date(t) : null;
}

export function getWalletSummary(
  expenses: FoodExpense[],
  config: FoodBudgetConfig,
  now: Date = new Date()
) {
  const month = now.getMonth();
  const year = now.getFullYear();
  const budgetPaise = safePaise(config.monthly_budget_paise);

  // Month boundaries use the runtime-local calendar (consistent with how
  // expenses are stamped client-side). Future-dated expenses are excluded so
  // a later-in-month entry cannot inflate current spend (mirrors weekly).
  const monthlyExpenses = (expenses || []).filter((e) => {
    const d = expenseDate(e);
    return d !== null && d <= now && d.getMonth() === month && d.getFullYear() === year;
  });

  const totalSpentPaise = monthlyExpenses.reduce((sum, e) => sum + safePaise(e.amount_paise), 0);
  const verifiedPaise = monthlyExpenses.filter((e) => e.is_verified_order).reduce((s, e) => s + safePaise(e.amount_paise), 0);
  const manualPaise = totalSpentPaise - verifiedPaise;

  const remainingPaise = Math.max(0, budgetPaise - totalSpentPaise);
  const overspendPaise = Math.max(0, totalSpentPaise - budgetPaise);

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const currentDay = now.getDate();
  const daysRemaining = Math.max(1, daysInMonth - currentDay + 1);
  const recommendedDailyLimitPaise = Math.round(remainingPaise / daysRemaining);

  const avgMealCostPaise = monthlyExpenses.length > 0 ? Math.round(totalSpentPaise / monthlyExpenses.length) : 0;

  // Weekly trend: last 7 days (invalid dates excluded, never counted as this week)
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(now.getDate() - 7);
  const weeklySpendPaise = (expenses || [])
    .filter((e) => {
      const d = expenseDate(e);
      return d !== null && d >= sevenDaysAgo && d <= now;
    })
    .reduce((sum, e) => sum + safePaise(e.amount_paise), 0);

  // Category breakdown
  const byCategory: Record<string, number> = {};
  monthlyExpenses.forEach((e) => {
    byCategory[e.category] = (byCategory[e.category] || 0) + safePaise(e.amount_paise);
  });

  const warningPct = Number.isFinite(config.warning_threshold_pct) ? config.warning_threshold_pct : 80;
  const isOverWarningThreshold = budgetPaise > 0 && (totalSpentPaise / budgetPaise) * 100 >= warningPct;

  return {
    totalSpentPaise,
    verifiedPaise,
    manualPaise,
    remainingPaise,
    overspendPaise,
    recommendedDailyLimitPaise,
    daysRemaining,
    avgMealCostPaise,
    weeklySpendPaise,
    byCategory,
    isOverWarningThreshold,
    monthlyExpensesCount: monthlyExpenses.length,
  };
}

export function addExpenseSafe(expenses: FoodExpense[], newExp: FoodExpense): { success: boolean; expenses: FoodExpense[]; reason?: string } {
  if (!newExp || !newExp.id) {
    return { success: false, expenses, reason: 'Expense id is required' };
  }
  if (!Number.isFinite(newExp.amount_paise) || newExp.amount_paise <= 0) {
    return { success: false, expenses, reason: 'Expense amount must be a positive paise value' };
  }
  if (!Number.isFinite(Date.parse(newExp.date))) {
    return { success: false, expenses, reason: 'Expense date is invalid' };
  }
  if (expenses.some((e) => e.id === newExp.id)) {
    return { success: false, expenses, reason: 'Duplicate expense prevented (idempotency)' };
  }
  // Prevent exact duplicate manual entry within same minute/title/amount
  const duplicate = expenses.find(
    (e) => e.title === newExp.title && e.amount_paise === newExp.amount_paise && e.date === newExp.date && !e.is_verified_order
  );
  if (duplicate) {
    return { success: false, expenses, reason: 'Potential duplicate manual expense detected' };
  }
  return { success: true, expenses: [...expenses, newExp] };
}
