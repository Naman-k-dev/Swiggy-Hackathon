import type {
  CampusEventCatering,
  CampusPoolProposal,
  FoodBudgetConfig,
  FoodExpense,
  NutritionPreferences,
  RewardAchievement,
  TimetableAvailability,
  WeeklyMealPlan,
} from '@/types/phase10';

const STORAGE_PREFIX = 'scc_p10';

export function todayIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function currentWeekStartIST(): string {
  const istNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const day = istNow.getDay(); // 0=Sun..6=Sat
  const diffToMon = (day + 6) % 7;
  istNow.setDate(istNow.getDate() - diffToMon);
  const y = istNow.getFullYear();
  const m = String(istNow.getMonth() + 1).padStart(2, '0');
  const d = String(istNow.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function keyFor(userId: string, scope: string, isDemo: boolean): string {
  return `${STORAGE_PREFIX}:${isDemo ? 'demo' : 'real'}:${userId}:${scope}`;
}

export function readLocalP10<T>(userId: string, scope: string, isDemo: boolean, fallback: T): T {
  if (typeof window === 'undefined' || !userId) return fallback;
  try {
    const raw = window.localStorage.getItem(keyFor(userId, scope, isDemo));
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeLocalP10<T>(userId: string, scope: string, isDemo: boolean, value: T): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(keyFor(userId, scope, isDemo), JSON.stringify(value));
  } catch {
    // quota exceeded — non-fatal
  }
}

/** Demo-only seeded expenses (NEVER used for real authenticated accounts). */
export function demoSeedExpenses(userId: string): FoodExpense[] {
  const date = todayIST();
  return [
    {
      id: `exp-demo-1-${userId}`,
      user_id: userId,
      title: 'Campus Canteen Thali (Demo)',
      category: 'Campus Canteen',
      amount_paise: 12000,
      date,
      is_verified_order: false,
      created_at: new Date().toISOString(),
    },
    {
      id: `exp-demo-2-${userId}`,
      user_id: userId,
      title: 'Biryani Blast Group Share (Demo)',
      category: 'Swiggy Order',
      amount_paise: 18500,
      date,
      is_verified_order: false,
      created_at: new Date().toISOString(),
    },
  ];
}

export type P10WalletState = { config: FoodBudgetConfig; expenses: FoodExpense[] };
export type P10RewardsState = RewardAchievement[];
export type P10TimetableState = TimetableAvailability[];
export type P10NutritionState = NutritionPreferences;
export type P10PlannerState = WeeklyMealPlan | null;
export type P10PoolsState = CampusPoolProposal[];
export type P10EventsState = CampusEventCatering[];
