'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/store/demo-context';
import { Compass } from 'lucide-react';
import { WeeklyMealPlannerWidget } from '@/components/phase10/WeeklyMealPlannerWidget';
import { EventCateringWidget } from '@/components/phase10/EventCateringWidget';
import { Interactive3DCampusMap } from '@/components/phase10/Interactive3DCampusMap';

/**
 * EXPLORE — Moments/CircleDine/Weekly Planner/discovery (Phase 10 IA).
 * Planner + Event Catering + illustrative 3D map live here; BuddyMatch keeps
 * its existing modal entry point from Home/Circles.
 */
export default function ExplorePage() {
  const router = useRouter();
  const { isAuthenticated } = useApp();

  useEffect(() => {
    if (!isAuthenticated) router.replace('/auth');
  }, [isAuthenticated, router]);

  if (!isAuthenticated) return null;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-black text-charcoal-900 dark:text-white">
          <Compass className="w-6 h-6 text-swiggy-orange" /> Explore
        </h1>
        <p className="text-sm text-charcoal-500 dark:text-slate-400">
          Weekly planning, event food estimates and the illustrative campus map. Nothing here places a live order.
        </p>
      </header>

      <WeeklyMealPlannerWidget />
      <EventCateringWidget />

      <section aria-label="Illustrative 3D campus map" className="space-y-2">
        <h2 className="text-sm font-black text-charcoal-900 dark:text-white">Campus food pickup map</h2>
        <Interactive3DCampusMap />
        <p className="text-[11px] text-charcoal-400 dark:text-slate-500 leading-relaxed">
          Software-rendered illustrative model (not a surveyed campus map, not hardware-WebGL verified). The accessible list below the map
          works without any 3D. Your existing procedural 3D food models on the landing page are unchanged.
        </p>
      </section>
    </div>
  );
}
