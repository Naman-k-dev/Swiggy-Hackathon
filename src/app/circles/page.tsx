'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/store/demo-context';
import { Users, Plus, ShieldCheck, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function CirclesDirectoryPage() {
  const router = useRouter();
  const { getUserCircles, isAuthenticated, currentUser } = useApp();
  const userCircles = getUserCircles();

  useEffect(() => {
    if (!isAuthenticated) router.replace('/auth');
  }, [isAuthenticated, router]);

  if (!isAuthenticated || !currentUser) return null;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-3xl border border-charcoal-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-orange-100 dark:bg-orange-950/40 flex items-center justify-center text-swiggy-orange">
            <Users className="w-6 h-6" />
          </span>
          <div>
            <h1 className="text-xl font-black text-charcoal-900 dark:text-white">Your Campus Circles</h1>
            <p className="text-xs text-charcoal-500 dark:text-slate-400">
              Manage all your food squads, shared carts, and coordinating meal windows.
            </p>
          </div>
        </div>
        <Link href="/circles/create">
          <Button className="rounded-2xl bg-swiggy-orange text-white font-bold gap-2">
            <Plus className="w-4 h-4" /> Create New Circle
          </Button>
        </Link>
      </header>

      <section className="space-y-4">
        {userCircles.length === 0 ? (
          <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-3xl border border-charcoal-200 dark:border-slate-800 p-8 space-y-4">
            <div className="w-16 h-16 rounded-full bg-orange-50 dark:bg-orange-950/40 text-swiggy-orange flex items-center justify-center mx-auto text-2xl font-bold">
              👥
            </div>
            <h2 className="text-lg font-bold text-charcoal-900 dark:text-white">No active circles yet</h2>
            <p className="text-xs text-charcoal-500 dark:text-slate-400 max-w-sm mx-auto">
              Join an existing circle with an invite code or create your own dining squad for hostel lunches, late-night hackathon fuel, and group orders.
            </p>
            <div className="flex justify-center gap-3">
              <Link href="/circles/create">
                <Button className="rounded-xl bg-swiggy-orange text-white font-bold">Create Circle</Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {userCircles.map((circle) => (
              <Link
                key={circle.id}
                href={`/circles/${circle.id}`}
                className="group p-5 rounded-2xl bg-white dark:bg-slate-900 border border-charcoal-200 dark:border-slate-800 shadow-sm hover:border-swiggy-orange transition-all flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950/40 text-swiggy-orange border border-orange-200/40 dark:border-orange-900">
                      {circle.college || 'PWII Noida'}
                    </span>
                    <span className="text-xs text-charcoal-400 font-mono">Code: {circle.invite_code}</span>
                  </div>
                  <h3 className="text-base font-black text-charcoal-900 dark:text-white group-hover:text-swiggy-orange transition-colors">
                    {circle.name}
                  </h3>
                  <p className="text-xs text-charcoal-500 dark:text-slate-400 line-clamp-2">
                    {circle.description || 'Coordinated food ordering circle.'}
                  </p>
                </div>
                <div className="pt-4 mt-4 border-t border-charcoal-100 dark:border-slate-800 flex items-center justify-between text-xs font-bold text-swiggy-orange">
                  <span className="flex items-center gap-1 text-charcoal-600 dark:text-slate-300">
                    <Users className="w-3.5 h-3.5 text-swiggy-orange" /> {circle.member_count || 1} members
                  </span>
                  <span className="flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                    Open Circle <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <footer className="bg-orange-50/60 dark:bg-slate-900/60 p-4 rounded-2xl border border-orange-200/40 dark:border-slate-800 flex items-center gap-3 text-xs text-charcoal-600 dark:text-slate-400">
        <ShieldCheck className="w-5 h-5 text-emerald-600 flex-shrink-0" />
        <p>
          Circles enforce strict RLS and membership verification. Only invited students or valid invite codes can access shared carts and CampusPool proposals.
        </p>
      </footer>
    </div>
  );
}
