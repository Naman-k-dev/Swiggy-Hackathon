import { FoodExpense, FoodBudgetConfig } from '@/types/phase10';

export function getWalletSummary(
  expenses: FoodExpense[],
  config: FoodBudgetConfig,
  now: Date = new Date()
) {
  const month = now.getMonth();
  const year = now.getFullYear();

  // For simplicity, we treat month boundaries based on selected "period" for summary
  const monthlyExpenses = expenses.filter((e) => {
    const d = new Date(e.date);
    return d.getMonth() === month && d.getFullYear() === year;
  });

  const totalSpentPaise = monthlyExpenses.reduce((sum, e) => sum + e.amount_paise, 0);
  const verifiedPaise = monthlyExpenses.filter((e) => e.is_verified_order).reduce((s, e) => s + e.amount_paise, 0);
  const manualPaise = totalSpentPaise - verifiedPaise;

  const remainingPaise = Math.max(0, config.monthly_budget_paise - totalSpentPaise);
  const overspendPaise = Math.max(0, totalSpentPaise - config.monthly_budget_paise);

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const currentDay = now.getDate();
  const daysRemaining = Math.max(1, daysInMonth - currentDay + 1);
  const recommendedDailyLimitPaise = Math.round(remainingPaise / daysRemaining);

  const avgMealCostPaise = monthlyExpenses.length > 0 ? Math.round(totalSpentPaise / monthlyExpenses.length) : 0;

  // Weekly trend: last 7 days
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(now.getDate() - 7);
  const weeklySpendPaise = expenses
    .filter((e) => new Date(e.date) >= sevenDaysAgo && new Date(e.date) <= now)
    .reduce((sum, e) => sum + e.amount_paise, 0);

  // Category breakdown
  const byCategory: Record<string, number> = {};
  monthlyExpenses.forEach((e) => {
    byCategory[e.category] = (byCategory[e.category] || 0) + e.amount_paise;
  });

  const isOverWarningThreshold = config.monthly_budget_paise > 0 && (totalSpentPaise / config.monthly_budget_paise) * 100 >= config.warning_threshold_pct;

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
