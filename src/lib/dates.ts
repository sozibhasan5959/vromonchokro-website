/** Today's date in Bangladesh (UTC+6, no DST) as YYYY-MM-DD. Offers and bookings use local days. */
export const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

/** 'YYYY-MM-DD…' → 'dd/mm/yyyy' (the way dates are written in Bangladesh). Anything else is returned as it is. */
export function dmy(v: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v ?? '');
}

/** 'dd/mm/yyyy' (also d-m-yyyy, d.m.yy) or 'YYYY-MM-DD' → 'YYYY-MM-DD'; null when it is not a real date. */
export function parseDmy(v: string): string | null {
  const t = v.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  const m = iso ? null : /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/.exec(t);
  const [y, mo, d] = iso ? [iso[1], iso[2], iso[3]] : m ? [m[3], m[2].padStart(2, '0'), m[1].padStart(2, '0')] : [];
  if (!y) return null;
  const out = `${y}-${mo}-${d}`;
  const dt = new Date(`${out}T00:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === out ? out : null;
}
