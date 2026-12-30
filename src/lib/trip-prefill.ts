/**
 * Remembers what a guest searched for (date and travellers) so booking forms open already filled in.
 * Browser only: kept in sessionStorage for the visit; URL parameters (?date=&adults=&children=) win.
 */
export type Trip = { date?: string; end?: string; adults?: number; children?: number };
const KEY = 'vc-trip';

export function saveTrip(trip: Trip) {
  try { sessionStorage.setItem(KEY, JSON.stringify(trip)); } catch { /* private mode */ }
}

/** Today in Dhaka (UTC+6), so a date picked late in the evening is not treated as past. */
const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

export function readTrip(): Trip {
  if (typeof window === 'undefined') return {};
  let t: Trip = {};
  try { t = JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; } catch { t = {}; }
  const q = new URLSearchParams(window.location.search);
  const date = q.get('date') || t.date;
  const end = q.get('end') || (q.get('date') ? undefined : t.end);
  const adults = Number(q.get('adults') || q.get('pax') || t.adults) || undefined;
  const children = Number(q.get('children') ?? t.children) || 0;
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= dhakaToday() ? date : undefined;
  return {
    date: day,
    end: day && end && /^\d{4}-\d{2}-\d{2}$/.test(end) && end >= day ? end : undefined,
    adults: adults && adults > 0 && adults < 100 ? Math.floor(adults) : undefined,
    children: children > 0 && children < 50 ? Math.floor(children) : 0,
  };
}
