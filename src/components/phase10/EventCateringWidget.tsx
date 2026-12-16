'use client';

import { useMemo, useState } from 'react';
import { PartyPopper, Users, IndianRupee, ClipboardList, ShieldAlert } from 'lucide-react';
import { DEMO_RESTAURANTS } from '@/lib/data/mock-restaurants';
import { estimateEventFoodPlan, paginateAttendees } from '@/lib/phase10/event-catering-engine';
import { formatPaise } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import type { CampusEventCatering } from '@/types/phase10';

/**
 * Campus Event Catering — planning estimates only.
 * This does NOT place a live bulk order: Swiggy catering capacity is not
 * verified via any API. Treat output as an enquiry checklist.
 */
export function EventCateringWidget() {
  const [open, setOpen] = useState(false);
  const [eventName, setEventName] = useState('Hackathon Day 2 Lunch');
  const [attendance, setAttendance] = useState('120');
  const [perPersonRupees, setPerPersonRupees] = useState('220');
  const [page, setPage] = useState(1);

  const attendees = Math.min(500, Math.max(20, parseInt(attendance, 10) || 20));
  const perPersonPaise = Math.max(0, (parseInt(perPersonRupees, 10) || 0) * 100);

  const event: CampusEventCatering = useMemo(
    () => ({
      id: 'event-demo',
      organizer_id: 'demo-organizer',
      organizer_name: 'You (organizer)',
      event_name: eventName || 'Campus Event',
      event_type: 'Hackathon',
      event_date: new Date().toISOString(),
      expected_attendance: attendees,
      confirmed_attendance: attendees,
      per_person_budget_paise: perPersonPaise,
      total_budget_paise: perPersonPaise * attendees,
      dietary_distribution: { veg: Math.round(attendees * 0.6), non_veg: Math.round(attendees * 0.35), jain: Math.round(attendees * 0.03), vegan: Math.round(attendees * 0.02) },
      status: 'planning',
      pickup_checklist: [],
      created_at: new Date().toISOString(),
    }),
    [eventName, attendees, perPersonPaise]
  );

  const plan = useMemo(() => estimateEventFoodPlan(event, DEMO_RESTAURANTS), [event]);
  const withinBudget = plan.feasible_restaurants.filter((r) => r.within_budget);
  const paged = paginateAttendees(withinBudget, page, 3);

  return (
    <div className="rounded-2xl border border-charcoal-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-charcoal-50 dark:hover:bg-slate-800 transition-colors"
      >
        <span className="flex items-center gap-2 font-bold text-sm text-charcoal-900 dark:text-white">
          <PartyPopper className="w-4 h-4 text-swiggy-orange" />
          Campus Event Catering
          <Badge variant="warning" size="sm">Estimate only • Not a live order</Badge>
        </span>
        <span className="text-xs font-bold text-swiggy-orange">{open ? 'Hide' : 'Plan event'}</span>
      </button>

      {open && (
        <div className="px-4 pb-4 pt-2 border-t border-charcoal-100 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap gap-3 items-end">
            <label className="text-xs font-bold text-charcoal-500 dark:text-slate-400 flex-1 min-w-[150px]">
              Event name
              <input
                value={eventName} onChange={(e) => setEventName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-charcoal-200 dark:border-slate-700 px-2.5 py-1.5 text-sm font-bold text-charcoal-900 dark:text-white bg-charcoal-50/60 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-swiggy-orange"
                aria-label="Event name"
              />
            </label>
            <label className="text-xs font-bold text-charcoal-500 dark:text-slate-400">
              Expected attendees (20–500)
              <span className="mt-1 flex items-center gap-1 rounded-lg border border-charcoal-200 dark:border-slate-700 px-2 py-1.5 bg-charcoal-50/60 dark:bg-slate-800">
                <Users className="w-3.5 h-3.5 text-charcoal-400" />
                <input
                  type="number" min={20} max={500} value={attendance}
                  onChange={(e) => { setAttendance(e.target.value); setPage(1); }}
                  className="w-16 bg-transparent text-sm font-bold text-charcoal-900 dark:text-white focus:outline-none"
                  aria-label="Expected attendance"
                />
              </span>
            </label>
            <label className="text-xs font-bold text-charcoal-500 dark:text-slate-400">
              Per-person budget
              <span className="mt-1 flex items-center gap-1 rounded-lg border border-charcoal-200 dark:border-slate-700 px-2 py-1.5 bg-charcoal-50/60 dark:bg-slate-800">
                <IndianRupee className="w-3.5 h-3.5 text-charcoal-400" />
                <input
                  type="number" min={0} step={10} value={perPersonRupees}
                  onChange={(e) => setPerPersonRupees(e.target.value)}
                  className="w-16 bg-transparent text-sm font-bold text-charcoal-900 dark:text-white focus:outline-none"
                  aria-label="Per-person budget in rupees"
                />
              </span>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-xl bg-charcoal-50 dark:bg-slate-800 px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-charcoal-400">Est. total</p>
              <p className="text-base font-extrabold text-charcoal-900 dark:text-white">{formatPaise(plan.estimated_total_paise)}</p>
            </div>
            <div className="rounded-xl bg-charcoal-50 dark:bg-slate-800 px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-charcoal-400">Per person</p>
              <p className="text-base font-extrabold text-charcoal-900 dark:text-white">{formatPaise(plan.per_person_paise)}</p>
            </div>
            <div className="rounded-xl bg-charcoal-50 dark:bg-slate-800 px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-charcoal-400">Budget cap</p>
              <p className="text-base font-extrabold text-charcoal-900 dark:text-white">{formatPaise(event.total_budget_paise)}</p>
            </div>
            <div className="rounded-xl bg-charcoal-50 dark:bg-slate-800 px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-charcoal-400">Veg / Non-veg / Jain / Vegan</p>
              <p className="text-xs font-extrabold text-charcoal-900 dark:text-white mt-1">
                {event.dietary_distribution.veg} / {event.dietary_distribution.non_veg} / {event.dietary_distribution.jain} / {event.dietary_distribution.vegan}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3 py-2.5 flex gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">{plan.capacity_note}</p>
          </div>

          <ul className="space-y-1">
            {plan.assumptions.map((a) => (
              <li key={a} className="text-[11px] text-charcoal-500 dark:text-slate-400 flex gap-1.5">
                <ClipboardList className="w-3.5 h-3.5 flex-shrink-0 mt-px text-charcoal-400" /> {a}
              </li>
            ))}
          </ul>

          <div>
            <p className="text-xs font-bold text-charcoal-600 dark:text-slate-300 mb-1.5">
              Cheapest catalog averages within per-person budget ({withinBudget.length} of {plan.feasible_restaurants.length} shown)
            </p>
            {paged.pageItems.length === 0 ? (
              <p className="text-xs text-charcoal-400 dark:text-slate-500">No catalog restaurant averages fit ₹{(perPersonPaise / 100).toFixed(0)}/person. Raise the per-person budget.</p>
            ) : (
              <ul className="space-y-1">
                {paged.pageItems.map((r) => (
                  <li key={r.id} className="flex items-center justify-between text-xs rounded-lg bg-charcoal-50/70 dark:bg-slate-800 px-2.5 py-1.5">
                    <span className="font-bold text-charcoal-800 dark:text-slate-200">{r.name}</span>
                    <span className="font-bold text-charcoal-600 dark:text-slate-300">avg {formatPaise(r.avg_item_paise)}/person</span>
                  </li>
                ))}
              </ul>
            )}
            {paged.totalPages > 1 && (
              <div className="flex items-center gap-2 mt-2">
                <button
                  type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="text-[11px] font-bold px-2 py-1 rounded-lg border border-charcoal-200 dark:border-slate-700 disabled:opacity-40"
                >Prev</button>
                <span className="text-[11px] text-charcoal-400">Page {page} of {paged.totalPages}</span>
                <button
                  type="button" disabled={page >= paged.totalPages} onClick={() => setPage((p) => Math.min(paged.totalPages, p + 1))}
                  className="text-[11px] font-bold px-2 py-1 rounded-lg border border-charcoal-200 dark:border-slate-700 disabled:opacity-40"
                >Next</button>
              </div>
            )}
            <p className="text-[10px] text-charcoal-400 dark:text-slate-500 mt-2 leading-relaxed">
              Next step in a live deployment: send this as a catering enquiry, get written confirmation of capacity/price, then track collection with the pickup checklist. No live Swiggy bulk order is placed by this planner.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
