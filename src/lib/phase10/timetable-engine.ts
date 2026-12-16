import { TimetableAvailability } from '@/types/phase10';

/**
 * Aggregate-only common window discovery. Never exposes individual schedules.
 * Returns "X of Y members available between A and B" — no names/classes.
 */
export function findCommonWindows(
  availabilitiesByUser: Record<string, TimetableAvailability[]>,
  day: TimetableAvailability['day_of_week']
): { day: string; windowStart: string; windowEnd: string; availableCount: number; totalMembers: number; label: string }[] {
  const userIds = Object.keys(availabilitiesByUser);
  if (userIds.length === 0) return [];

  // Candidate slots: every user's start/end boundaries (invalid times ignored)
  const boundaries = new Set<string>();
  Object.values(availabilitiesByUser).forEach((list) => (list || []).filter((a) => a && a.day_of_week === day && isValidHHMM(a.free_start_time) && isValidHHMM(a.free_end_time)).forEach((a) => { boundaries.add(a.free_start_time); boundaries.add(a.free_end_time); }));
  const sorted = [...boundaries].sort();
  const results: { day: string; windowStart: string; windowEnd: string; availableCount: number; totalMembers: number; label: string }[] = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i], end = sorted[i + 1];
    if (start >= end) continue;
    const availableCount = userIds.filter((uid) =>
      (availabilitiesByUser[uid] || []).some((a) => a && a.day_of_week === day && isValidHHMM(a.free_start_time) && isValidHHMM(a.free_end_time) && a.free_start_time <= start && a.free_end_time >= end)
    ).length;
    if (availableCount === 0) continue;
    // Merge contiguous identical counts
    const last = results[results.length - 1];
    if (last && last.windowEnd === start && last.availableCount === availableCount) {
      last.windowEnd = end;
      last.label = `${availableCount} of ${userIds.length} members are available between ${formatTime(last.windowStart)} and ${formatTime(last.windowEnd)}.`;
    } else {
      results.push({ day, windowStart: start, windowEnd: end, availableCount, totalMembers: userIds.length, label: `${availableCount} of ${userIds.length} members are available between ${formatTime(start)} and ${formatTime(end)}.` });
    }
  }
  return results.sort((a, b) => b.availableCount - a.availableCount || a.windowStart.localeCompare(b.windowStart));
}

export function formatTime(hhmm: string) {
  const [h, m] = String(hhmm || '').split(':').map(Number);
  if (!Number.isFinite(h) || h < 0 || h > 23) return '--:--';
  const mins = Number.isFinite(m) ? Math.min(59, Math.max(0, Math.trunc(m))) : 0;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:${String(mins).padStart(2, '0')} ${ampm}`;
}

/** Strict HH:MM (24h) validation used by boundary collection. */
export function isValidHHMM(v: unknown): v is string {
  return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}

/**
 * Safe minimal .ics parser: extracts DTSTART/DTEND only. Ignores
 * summaries/descriptions (privacy).
 *
 * Timezone handling: floating times (no Z, no TZID param) are interpreted as
 * Asia/Kolkata local wall-clock — matching the campus domain. UTC times
 * (trailing Z) are converted to Asia/Kolkata before day/time extraction.
 */
export function parseIcsAvailability(icsText: string, userId: string): TimetableAvailability[] {
  const out: TimetableAvailability[] = [];
  const events = String(icsText || '').split('BEGIN:VEVENT');
  const dayMap = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
  let n = 0;

  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  });

  for (const ev of events.slice(1)) {
    const startMatch = ev.match(/DTSTART(?:;[^:\n]*)?:(\d{8}T\d{6})(Z)?/);
    const endMatch = ev.match(/DTEND(?:;[^:\n]*)?:(\d{8}T\d{6})(Z)?/);
    if (!startMatch || !endMatch) continue;
    const s = startMatch[1], e = endMatch[1];
    const isUtc = startMatch[2] === 'Z';
    const isoOf = (v: string) => `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}T${v.slice(9, 11)}:${v.slice(11, 13)}:${v.slice(13, 15)}${isUtc ? 'Z' : '+05:30'}`;
    const startDate = new Date(isoOf(s));
    const endDate = new Date(isoOf(e));
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) continue;

    const toKolkata = (d: Date) => {
      const parts = fmt.formatToParts(d);
      const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
      const hour = get('hour') === '24' ? '00' : get('hour');
      return `${hour}:${get('minute')}`;
    };
    const dayLabel = fmt.formatToParts(startDate).find((p) => p.type === 'weekday')?.value || '';
    const dayOfWeek = (dayMap as readonly string[]).includes(dayLabel) ? (dayLabel as (typeof dayMap)[number]) : dayMap[startDate.getDay()];
    const startTime = toKolkata(startDate);
    const endTime = toKolkata(endDate);
    if (!isValidHHMM(startTime) || !isValidHHMM(endTime)) continue;
    out.push({ id: `ics-${userId}-${n++}`, user_id: userId, day_of_week: dayOfWeek, free_start_time: startTime, free_end_time: endTime });
    if (out.length > 100) break;
  }
  return out;
}
