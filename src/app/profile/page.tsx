'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/store/demo-context';
import { User, Moon, Sun } from 'lucide-react';
import { CampusWalletWidget } from '@/components/phase10/CampusWalletWidget';
import { NutritionAndRewardsWidget } from '@/components/phase10/NutritionAndRewardsWidget';
import { Button } from '@/components/ui/button';

/**
 * PROFILE — Wallet, Rewards, Nutrition prefs, theme (Phase 10 IA).
 * Wallet is a personal budget tracker, not a stored-value financial wallet.
 * Health preferences stay local to this user; defaults are off (private).
 */
export default function ProfilePage() {
  const router = useRouter();
  const { currentUser, isAuthenticated, theme, toggleTheme } = useApp();

  useEffect(() => {
    if (!isAuthenticated) router.replace('/auth');
  }, [isAuthenticated, router]);

  if (!isAuthenticated || !currentUser) return null;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-2xl bg-swiggy-orange/10 flex items-center justify-center text-swiggy-orange">
            <User className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-xl font-black text-charcoal-900 dark:text-white">{currentUser.full_name}</h1>
            <p className="text-xs text-charcoal-500 dark:text-slate-400">
              {currentUser.email || 'Campus student'} • Your budget, rewards and nutrition preferences live here — not on Home.
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={toggleTheme} className="rounded-xl gap-1.5" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          {theme === 'dark' ? 'Light' : 'Dark'}
        </Button>
      </header>

      <CampusWalletWidget userId={currentUser.id} />
      <NutritionAndRewardsWidget />
    </div>
  );
}
