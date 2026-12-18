import React from 'react';
import Link from 'next/link';
import { Heart } from 'lucide-react';

export function Footer() {
  return (
    <footer className="bg-charcoal-900 dark:bg-[#0b0d14]/90 backdrop-blur-xl text-white border-t border-charcoal-800 dark:border-white/[0.08] mt-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-swiggy-orange to-orange-600 flex items-center justify-center text-white shadow-sm shadow-orange-500/25">
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                <path d="M12 2C7.8 2 4.5 5.2 4.5 9.3c0 4.8 5.6 10.6 7.1 12.1.2.2.6.2.8 0 1.5-1.5 7.1-7.3 7.1-12.1C19.5 5.2 16.2 2 12 2zm0 10.2a2.9 2.9 0 1 1 0-5.8 2.9 2.9 0 0 1 0 5.8z" />
              </svg>
            </div>
            <div>
              <span className="font-extrabold text-base text-white tracking-tight block leading-tight">
                Swiggy Campus Circles
              </span>
              <span className="text-xs text-zinc-400">
                Group ordering, shared carts & automatic bill splitting for college students.
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-semibold text-zinc-300">
            <Link href="/dashboard" className="hover:text-swiggy-orange transition">
              Dashboard
            </Link>
            <Link href="/circles" className="hover:text-swiggy-orange transition">
              Circles
            </Link>
            <Link href="/circles/create" className="hover:text-swiggy-orange transition">
              Create Circle
            </Link>
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-charcoal-800 dark:border-white/[0.08] flex flex-col sm:flex-row items-center justify-between text-[11px] text-zinc-400 gap-3">
          <p>© 2026 Swiggy Campus Circles • Team: <span className="text-zinc-200 font-semibold">CSE Lunch Squad</span> • Simulated orders only</p>
          <p className="flex items-center gap-1">
            Built by CSE Lunch Squad with <Heart className="w-3.5 h-3.5 text-red-500 fill-red-500" />
          </p>
        </div>
      </div>
    </footer>
  );
}
