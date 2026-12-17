'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Clock, Users, Sparkles, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TimetableAvailability } from '@/types/phase10';
import { findCommonWindows, formatTime, parseIcsAvailability } from '@/lib/phase10/timetable-engine';
import { useApp } from '@/lib/store/demo-context';
import {
  fetchCloudTimetable,
  upsertCloudTimetableWindow,
  deleteCloudTimetableWindow,
  isUuid,
} from '@/lib/supabase/cloud-sync';
import { readLocalP10, writeLocalP10 } from '@/lib/phase10/persistence';

export function TimetableSyncWidget() {
  const { currentUser, isDemoMode, getUserCircles, getCircleMembers, scheduleMealWindow } = useApp();
  const [myAvailability, setMyAvailability] = useState<TimetableAvailability[]>([]);
  const [newDay, setNewDay] = useState<TimetableAvailability['day_of_week']>('Mon');
  const [startTime, setStartTime] = useState('12:30');
  const [endTime, setEndTime] = useState('13:30');
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const local = readLocalP10<TimetableAvailability[]>(currentUser.id, 'timetable', isDemoMode, []);
      if (!isDemoMode && isUuid(currentUser.id)) {
        const cloud = await fetchCloudTimetable(currentUser.id);
        if (!active) return;
        setMyAvailability(cloud.length > 0 ? cloud : local);
      } else {
        setMyAvailability(
          local.length > 0
            ? local
            : isDemoMode
              ? [
                  { id: 'avail-demo-1', user_id: currentUser.id, day_of_week: 'Mon', free_start_time: '12:30', free_end_time: '14:00' },
                  { id: 'avail-demo-2', user_id: currentUser.id, day_of_week: 'Tue', free_start_time: '13:00', free_end_time: '14:30' },
                ]
              : []
        );
      }
    };
    load();
    return () => { active = false; };
  }, [currentUser.id, isDemoMode]);

  const persistLocal = (items: TimetableAvailability[]) => {
    writeLocalP10(currentUser.id, 'timetable', isDemoMode, items);
  };

  // Aggregate-only window computation: in real mode only uses current user's saved windows
  // (plus server RPC aggregate when configured); in demo mode simulates peer availability.
  const aggregateMap = useMemo(() => {
    const map: Record<string, TimetableAvailability[]> = { [currentUser.id]: myAvailability };
    if (isDemoMode) {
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
    }
    return map;
  }, [myAvailability, currentUser.id, isDemoMode, getUserCircles, getCircleMembers]);

  const dayWindows = useMemo(() => findCommonWindows(aggregateMap, newDay), [aggregateMap, newDay]);

  const addAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (startTime >= endTime) return;
    const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `avail-${Date.now()}`;
    const item: TimetableAvailability = {
      id,
      user_id: currentUser.id,
      day_of_week: newDay,
      free_start_time: startTime,
      free_end_time: endTime,
    };
    const next = [...myAvailability, item];
    setMyAvailability(next);
    persistLocal(next);
    if (!isDemoMode && isUuid(currentUser.id)) {
      await upsertCloudTimetableWindow(item);
    }
  };

  const removeAvailability = async (id: string) => {
    const next = myAvailability.filter((x) => x.id !== id);
    setMyAvailability(next);
    persistLocal(next);
    if (!isDemoMode && isUuid(currentUser.id)) {
      await deleteCloudTimetableWindow(id, currentUser.id);
    }
  };

  const handleIcsUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 256 * 1024 || !file.name.toLowerCase().endsWith('.ics')) {
      setNotice('Please select a valid .ics calendar file under 256 KB.');
      return;
    }
    const text = await file.text();
    const parsed = parseIcsAvailability(text, currentUser.id);
    if (parsed.length === 0) {
      setNotice('No free time slots could be extracted from that .ics file.');
      return;
    }
    const next = [...myAvailability, ...parsed.slice(0, 14)];
    setMyAvailability(next);
    persistLocal(next);
    if (!isDemoMode && isUuid(currentUser.id)) {
      for (const item of parsed.slice(0, 14)) {
        await upsertCloudTimetableWindow(item);
      }
    }
    setNotice(`Imported ${Math.min(14, parsed.length)} availability window(s). Class names were discarded for privacy.`);
  };

  const proposeCommonWindow = (start: string) => {
    const circles = getUserCircles();
    if (circles.length === 0) {
      setNotice('Join or create a Circle first to propose a common meal window.');
      return;
    }
    const target = circles[0];
    scheduleMealWindow({
      circleId: target.id,
      mealType: 'Lunch',
      title: `${newDay} Common Window (${formatTime(start)})`,
      targetTime: start,
      cutoffMinutesBefore: 30,
      recurrence: 'weekdays',
      restaurantId: 'rest-1',
      pickupPoint: 'Main Gate Pickup Hub',
      startSessionImmediately: false,
    });
    setNotice(`Proposed ${newDay} ${formatTime(start)} meal window to ${target.name}.`);
  };

  return (
    <div className="rounded-2xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-sky-100 dark:bg-sky-950/40 flex items-center justify-center text-sky-600"><Clock className="w-4 h-4" /></div>
          <div>
            <h3 className="font-bold text-sm text-charcoal-900 dark:text-white">Smart Timetable Sync</h3>
            <p className="text-[11px] text-charcoal-500 dark:text-slate-400">Common meal windows • Aggregate only (your schedule stays private)</p>
          </div>
        </div>
        <div>
          <input ref={fileRef} type="file" accept=".ics" onChange={handleIcsUpload} className="hidden" aria-label="Upload .ics calendar" />
          <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} className="h-7 text-[10px] rounded-lg gap-1">
            <Upload className="w-3 h-3" /> Import .ics
          </Button>
        </div>
      </div>

      {notice && (
        <p className="text-[11px] text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/30 px-3 py-1.5 rounded-lg">{notice}</p>
      )}

      {dayWindows.length > 0 ? (
        <div className="bg-sky-50/70 dark:bg-slate-800 p-3 rounded-xl space-y-1.5">
          <p className="text-xs font-bold text-charcoal-900 dark:text-white flex items-center gap-1.5"><Users className="w-3.5 h-3.5 text-sky-600" /> Best common window — {newDay}</p>
          {dayWindows.slice(0, 2).map((w, i) => (
            <div key={i} className="flex items-center justify-between gap-2 text-xs">
              <span className="text-charcoal-700 dark:text-slate-200">{w.label}</span>
              <div className="flex items-center gap-1.5">
                <Badge variant={i === 0 ? 'success' : 'warning'} size="sm" className="text-[9px]">{w.availableCount}/{w.totalMembers}</Badge>
                <Button type="button" size="sm" variant="outline" onClick={() => proposeCommonWindow(w.windowStart)} className="h-6 text-[9px] px-2 rounded">Propose</Button>
              </div>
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
            <button type="button" onClick={() => removeAvailability(a.id)} className="text-red-500 hover:text-red-700 p-1" aria-label="Delete availability"><Trash2 className="w-3.5 h-3.5" /></button>
          </li>
        ))}
      </ul>
      <p className="text-[9px] text-charcoal-400 dark:text-slate-500">We never show class names or individual timetables to Circle members — only aggregate counts.</p>
    </div>
  );
}
