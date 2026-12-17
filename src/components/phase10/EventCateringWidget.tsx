'use client';

import { useMemo, useState, useEffect } from 'react';
import { PartyPopper, Users, IndianRupee, ClipboardList, ShieldAlert, Download, Save } from 'lucide-react';
import { estimateEventFoodPlan, paginateAttendees } from '@/lib/phase10/event-catering-engine';
import { formatPaise } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useApp } from '@/lib/store/demo-context';
import { fetchCloudCampusEvents, upsertCloudCampusEvent, isUuid } from '@/lib/supabase/cloud-sync';
import { readLocalP10, writeLocalP10 } from '@/lib/phase10/persistence';
import type { CampusEventCatering } from '@/types/phase10';

/**
 * Campus Event Catering — planning estimates only.
 * This does NOT place a live bulk order: Swiggy catering capacity is not
 * verified via any API. Treat output as an enquiry checklist.
 */
export function EventCateringWidget() {
  const { currentUser, restaurants, isDemoMode } = useApp();
  const [open, setOpen] = useState(false);
  const [eventName, setEventName] = useState('Hackathon Day 2 Lunch');
  const [attendance, setAttendance] = useState('120');
  const [perPersonRupees, setPerPersonRupees] = useState('220');
  const [page, setPage] = useState(1);
  const [savedEvents, setSavedEvents] = useState<CampusEventCatering[]>([]);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const local = readLocalP10<CampusEventCatering[]>(currentUser.id, 'events', isDemoMode, []);
      if (!isDemoMode && isUuid(currentUser.id)) {
        const cloud = await fetchCloudCampusEvents(currentUser.id);
        if (!active) return;
        setSavedEvents(cloud.length > 0 ? cloud : local);
      } else {
        setSavedEvents(local);
      }
    };
    load();
    return () => { active = false; };
  }, [currentUser.id, isDemoMode]);

  const attendees = Math.min(500, Math.max(20, parseInt(attendance, 10) || 20));
  const perPersonPaise = Math.max(0, (parseInt(perPersonRupees, 10) || 0) * 100);

  const event: CampusEventCatering = useMemo(
    () => ({
      id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `event-${Date.now()}`,
      organizer_id: currentUser.id,
      organizer_name: `${currentUser.full_name} (organizer)`,
      event_name: eventName || 'Campus Event',
      event_type: 'Hackathon',
      event_date: new Date().toISOString().slice(0, 10),
      expected_attendance: attendees,
      confirmed_attendance: attendees,
      per_person_budget_paise: perPersonPaise,
      total_budget_paise: perPersonPaise * attendees,
      dietary_distribution: {
        veg: Math.round(attendees * 0.6),
        non_veg: Math.round(attendees * 0.35),
        jain: Math.round(attendees * 0.03),
        vegan: Math.round(attendees * 0.02),
      },
      status: 'planning',
      pickup_checklist: ['Confirm gate pickup desk', 'Verify veg/non-veg box labels', 'Assign 2 student coordinators'],
      created_at: new Date().toISOString(),
    }),
    [currentUser.id, currentUser.full_name, eventName, attendees, perPersonPaise]
  );

  const plan = useMemo(() => estimateEventFoodPlan(event, restaurants), [event, restaurants]);
  const withinBudget = plan.feasible_restaurants.filter((r) => r.within_budget);
  const paged = paginateAttendees(withinBudget, page, 3);

  const handleSaveEvent = async () => {
    const next = [event, ...savedEvents.slice(0, 9)];
    setSavedEvents(next);
    writeLocalP10(currentUser.id, 'events', isDemoMode, next);
    if (!isDemoMode && isUuid(currentUser.id)) {
      await upsertCloudCampusEvent(event);
    }
    setSaveMsg('Event plan saved.');
    setTimeout(() => setSaveMsg(null), 2000);
  };

  const handleExportCsv = () => {
    const rows = [
      ['Event Name', 'Organizer', 'Expected Attendees', 'Per Person (INR)', 'Total Budget (INR)', 'Status', 'Notice'],
      [
        `"${event.event_name.replace(/"/g, '""')}"`,
        `"${event.organizer_name.replace(/"/g, '""')}"`,
        String(event.expected_attendance),
        String(Math.round(event.per_person_budget_paise / 100)),
        String(Math.round(event.total_budget_paise / 100)),
        event.status,
        '"Estimate only - provider bulk capacity unconfirmed"',
      ],
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `catering-estimate-${event.event_date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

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
                  onChange={(e) => { setPerPersonRupees(e.target.value); setPage(1); }}
                  className="w-16 bg-transparent text-sm font-bold text-charcoal-900 dark:text-white focus:outline-none"
                  aria-label="Per-person budget in rupees"
                />
              </span>
            </label>
          </div>

          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>
              Total estimate: <strong>{formatPaise(plan.estimated_total_paise)}</strong> for {attendees} attendees
              ({event.dietary_distribution.veg} Veg / {event.dietary_distribution.non_veg} Non-Veg).
              {plan.capacity_note}
            </span>
          </div>

          {paged.pageItems.length === 0 ? (
            <p className="text-xs text-charcoal-500 dark:text-slate-400 py-2">
              No catalog restaurants fit ₹{perPersonRupees}/person. Increase per-person budget to see candidate enquiries.
            </p>
          ) : (
            <div className="space-y-2">
              {paged.pageItems.map((r) => (
                <div key={r.id} className="rounded-xl border border-charcoal-100 dark:border-slate-800 px-3 py-2 text-xs flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-charcoal-900 dark:text-white">{r.name}</p>
                    <p className="text-charcoal-500 dark:text-slate-400">
                      Est. {formatPaise(r.avg_item_paise)}/person • Total {formatPaise(r.avg_item_paise * attendees)}
                    </p>
                  </div>
                  <Badge variant="outline" size="sm">Enquiry only</Badge>
                </div>
              ))}
              {paged.totalPages > 1 && (
                <div className="flex items-center justify-between text-xs pt-1">
                  <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-2 py-1 rounded border border-charcoal-200 dark:border-slate-700 disabled:opacity-40">Prev</button>
                  <span className="text-charcoal-500">Page {page} / {paged.totalPages}</span>
                  <button type="button" disabled={page >= paged.totalPages} onClick={() => setPage((p) => p + 1)} className="px-2 py-1 rounded border border-charcoal-200 dark:border-slate-700 disabled:opacity-40">Next</button>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button type="button" size="sm" onClick={handleSaveEvent} className="h-7 text-[11px] bg-swiggy-orange text-white gap-1">
              <Save className="w-3 h-3" /> Save Event Plan
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={handleExportCsv} className="h-7 text-[11px] gap-1">
              <Download className="w-3 h-3" /> Export CSV
            </Button>
            {saveMsg && <span className="text-[11px] text-emerald-600 font-semibold">{saveMsg}</span>}
            {savedEvents.length > 0 && (
              <span className="text-[11px] text-charcoal-400 ml-auto">{savedEvents.length} saved plan(s)</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-charcoal-400">
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Pickup checklist: confirm gate desk, segregate veg/non-veg boxes, assign 2 coordinators.</span>
          </div>
        </div>
      )}
    </div>
  );
}
