'use client';

/**
 * Route-segment error boundary.
 *
 * Without this, any runtime throw inside a page collapses to Next's bare
 * default error screen. We render a branded, recoverable fallback and offer
 * a one-tap retry (reset re-renders the segment) plus a way home.
 */
import Link from 'next/link';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-[60vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full text-center rounded-3xl border border-charcoal-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm">
        <p className="text-5xl font-black text-orange-600 mb-3">Oops</p>
        <h1 className="text-xl font-bold text-charcoal-900 dark:text-white mb-2">
          Something went wrong on this page
        </h1>
        <p className="text-sm text-charcoal-500 dark:text-slate-400 mb-6">
          This only affected the page you were viewing — your saved circles and cart should still be here when you retry.
          {error?.digest ? ' (Reference: ' + error.digest + ')' : ''}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-2xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-orange-700 transition-colors"
          >
            Try again
          </button>
          <Link
            href="/dashboard"
            className="rounded-2xl border border-charcoal-200 dark:border-slate-700 px-5 py-2.5 text-sm font-bold text-charcoal-700 dark:text-slate-200 hover:bg-charcoal-50 dark:hover:bg-slate-800 transition-colors"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
