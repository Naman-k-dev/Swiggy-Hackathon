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

  // Candidate slots: every user's start/end boundaries
  const boundaries = new Set<string>();
  Object.values(availabilitiesByUser).forEach((list) => list.filter((a) => a.day_of_week === day).forEach((a) => { boundaries.add(a.free_start_time); boundaries.add(a.free_end_time); }));
  const sorted = [...boundaries].sort();
  const results: { day: string; windowStart: string; windowEnd: string; availableCount: number; totalMembers: number; label: string }[] = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i], end = sorted[i + 1];
    if (start >= end) continue;
    const availableCount = userIds.filter((uid) =>
      availabilitiesByUser[uid].some((a) => a.day_of_week === day && a.free_start_time <= start && a.free_end_time >= end)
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
  const [h, m] = hhmm.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:${String(m || 0).padStart(2, '0')} ${ampm}`;
}

/** Safe minimal .ics parser: extracts DTSTART/DTEND + RRULE day only. Ignores summaries/descriptions (privacy). */
export function parseIcsAvailability(icsText: string, userId: string): TimetableAvailability[] {
  const out: TimetableAvailability[] = [];
  const events = icsText.split('BEGIN:VEVENT');
  const dayMap = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
  let n = 0;
  for (const ev of events.slice(1)) {
    const startMatch = ev.match(/DTSTART[^:\n]*:(\d{8}T\d{6})/);
    const endMatch = ev.match(/DTEND[^:\n]*:(\d{8}T\d{6})/);
    if (!startMatch || !endMatch) continue;
    // Invert: free time is NOT parsed here — caller treats busy blocks; we return busy-as-availability placeholder inverted in UI.
    // For safety we only record date/time windows present, no titles.
    const s = startMatch[1], e = endMatch[1];
    const dateObj = new Date(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(9, 11)}:${s.slice(11, 13)}:00+05:30`);
    if (isNaN(dateObj.getTime())) continue;
    out.push({ id: `ics-${userId}-${n++}`, user_id: userId, day_of_week: dayMap[dateObj.getDay()], free_start_time: `${s.slice(9, 11)}:${s.slice(11, 13)}`, free_end_time: `${e.slice(9, 11)}:${e.slice(11, 13)}` });
    if (out.length > 100) break;
  }
  return out;
}
