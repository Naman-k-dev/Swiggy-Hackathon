'use client';

import React, { useState, useMemo } from 'react';
import { Clock, Users, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TimetableAvailability } from '@/types/phase10';
import { findCommonWindows, formatTime } from '@/lib/phase10/timetable-engine';
import { useApp } from '@/lib/store/demo-context';

export function TimetableSyncWidget() {
  const { currentUser, getUserCircles, getCircleMembers } = useApp();
  const [myAvailability, setMyAvailability] = useState<TimetableAvailability[]>([
    { id: 'avail-1', user_id: currentUser.id, day_of_week: 'Mon', free_start_time: '12:30', free_end_time: '14:00' },
    { id: 'avail-2', user_id: currentUser.id, day_of_week: 'Tue', free_start_time: '13:00', free_end_time: '14:30' },
  ]);
  const [newDay, setNewDay] = useState<TimetableAvailability['day_of_week']>('Mon');
  const [startTime, setStartTime] = useState('12:30');
  const [endTime, setEndTime] = useState('13:30');

  // Aggregate-only simulation: other members assumed available Mon 12:45–13:30 (never expose their schedules)
  const aggregateMap = useMemo(() => {
    const map: Record<string, TimetableAvailability[]> = { [currentUser.id]: myAvailability };
    const circles = getUserCircles();
    circles.forEach((c) => {
      getCircleMembers(c.id).forEach((m) => {
        if (m.user_id === currentUser.id) return;
        if (!map[m.user_id]) {
          map[m.user_id] = [
            { id: `agg-${m.user_id}-mon`, user_id: m.user_id, day_of_week: 'Mon', free_start_time: '11:00', free_end_time: '15:00' },
            { id: `agg-${m.user_id}-tue`, user_id: m.user_id, day_of_week: 'Tue', free_start_time: '12:00', free_end_time: '15:00' },
          ];
        }
      });
    });
    return map;
  }, [myAvailability, currentUser.id, getUserCircles, getCircleMembers]);

  const monWindows = useMemo(() => findCommonWindows(aggregateMap, 'Mon'), [aggregateMap]);

  const addAvailability = (e: React.FormEvent) => {
    e.preventDefault();
    if (startTime >= endTime) return;
    setMyAvailability((prev) => [...prev, { id: `avail-${Date.now()}`, user_id: currentUser.id, day_of_week: newDay, free_start_time: startTime, free_end_time: endTime }]);
  };

  return (
    <div className="rounded-2xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm space-y-3">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-xl bg-sky-100 dark:bg-sky-950/40 flex items-center justify-center text-sky-600"><Clock className="w-4 h-4" /></div>
        <div><h3 className="font-bold text-sm text-charcoal-900 dark:text-white">Smart Timetable Sync</h3><p className="text-[11px] text-charcoal-500 dark:text-slate-400">Common meal windows • Aggregate only (your schedule stays private)</p></div>
      </div>

      {monWindows.length > 0 ? (
        <div className="bg-sky-50/70 dark:bg-slate-800 p-3 rounded-xl space-y-1.5">
          <p className="text-xs font-bold text-charcoal-900 dark:text-white flex items-center gap-1.5"><Users className="w-3.5 h-3.5 text-sky-600" /> Best common window — Monday</p>
          {monWindows.slice(0, 2).map((w, i) => (
            <div key={i} className="flex items-center justify-between text-xs">
              <span className="text-charcoal-700 dark:text-slate-200">{w.label}</span>
              <Badge variant={i === 0 ? 'success' : 'warning'} size="sm" className="text-[9px]">{w.availableCount}/{w.totalMembers}</Badge>
            </div>
          ))}
          <p className="text-[10px] text-charcoal-400 dark:text-slate-500">Suggested cutoff: 30 min before window. Admin must confirm before creating a session.</p>
        </div>
      ) : (
        <p className="text-xs text-charcoal-500 dark:text-slate-400">Add your free time below to discover a common window with your Circle.</p>
      )}

      <form onSubmit={addAvailability} className="flex flex-wrap gap-1.5 items-end">
        <label className="text-[10px] font-bold text-charcoal-500 dark:text-slate-400">Day<select value={newDay} onChange={(e) => setNewDay(e.target.value as TimetableAvailability['day_of_week'])} className="block mt-0.5 px-2 py-1.5 text-xs rounded-lg border border-charcoal-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-charcoal-900 dark:text-white">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d) => <option key={d} value={d}>{d}</option>)}</select></label>
        <label className="text-[10px] font-bold text-charcoal-500 dark:text-slate-400">Free from<input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="block mt-0.5 px-2 py-1.5 text-xs rounded-lg border border-charcoal-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-charcoal-900 dark:text-white" /></label>
        <label className="text-[10px] font-bold text-charcoal-500 dark:text-slate-400">Until<input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="block mt-0.5 px-2 py-1.5 text-xs rounded-lg border border-charcoal-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-charcoal-900 dark:text-white" /></label>
        <Button type="submit" size="sm" className="h-8 text-[11px] font-bold bg-swiggy-orange text-white rounded-lg gap-1"><Sparkles className="w-3 h-3" /> Add window</Button>
      </form>

      <ul className="space-y-1">
        {myAvailability.map((a) => (
          <li key={a.id} className="flex items-center justify-between text-xs bg-charcoal-50/70 dark:bg-slate-800 px-2.5 py-1.5 rounded-lg">
            <span className="text-charcoal-700 dark:text-slate-200">{a.day_of_week}: {formatTime(a.free_start_time)} – {formatTime(a.free_end_time)} (IST)</span>
            <button onClick={() => setMyAvailability((p) => p.filter((x) => x.id !== a.id))} className="text-red-500 hover:text-red-700 p-1" aria-label="Delete availability"><Trash2 className="w-3.5 h-3.5" /></button>
          </li>
        ))}
      </ul>
      <p className="text-[9px] text-charcoal-400 dark:text-slate-500">We never show class names or individual timetables to Circle members — only aggregate counts.</p>
    </div>
  );
}
