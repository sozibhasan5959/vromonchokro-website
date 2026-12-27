/**
 * Packages of a tour (Standard, Deluxe, 4 star hotel ...), set in the ERP on the tour itself. Shared by the website,
 * the booking API and the ERP. A package is booked as "tour:slug#key"; the key changes with the name or the price, so
 * a guest can never pay an old price from a page left open.
 */
export type TourPackage = {
  key: string; name_bn: string; name_en: string; price: number | null; images: string[];
  note_bn: string; note_en: string; includes_bn: string[]; includes_en: string[];
};

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const rows = (v: unknown) => str(v).split(/\r?\n/).map((x) => x.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
/** "৳ ৪৫,০০০" → 45000 */
export function toPrice(v: unknown): number | null {
  const n = Number(String(v ?? '').replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 && n < 100_000_000 ? Math.round(n * 100) / 100 : null;
}
/** Short stable id (FNV-1a). */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36).padStart(7, '0');
}

export function parsePackages(raw: unknown): TourPackage[] {
  let v: unknown = raw;
  if (typeof raw === 'string') { try { v = JSON.parse(raw || '[]'); } catch { v = []; } }
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: TourPackage[] = [];
  for (const p of v as Record<string, unknown>[]) {
    const name_bn = str(p?.name_bn) || str(p?.name_en), name_en = str(p?.name_en) || str(p?.name_bn);
    if (!name_bn) continue;
    const price = toPrice(p?.price);
    const key = hash(`${name_bn}|${name_en}|${price ?? ''}`);
    if (seen.has(key)) continue; // the very same package typed twice
    seen.add(key);
    out.push({ key, name_bn, name_en, price, images: rows(p?.images), note_bn: str(p?.note_bn), note_en: str(p?.note_en), includes_bn: rows(p?.includes_bn), includes_en: rows(p?.includes_en) });
  }
  return out.slice(0, 20);
}

/**
 * How many days after the start the guest is back: "2 Nights 3 Days" → 2, "3 days" → 2, a day trip → 0.
 * Null when the text does not say, so the guest picks the return date.
 */
export function daysAway(...texts: (string | null | undefined)[]): number | null {
  for (const raw of texts) {
    const s = (raw || '').toLowerCase().replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
    if (!s.trim()) continue;
    const nights = /(\d{1,2})\s*(?:nights?|রাত)/.exec(s);
    if (nights) return Number(nights[1]);
    const days = /(\d{1,2})\s*(?:days?|দিন)/.exec(s);
    if (days) return Math.max(0, Number(days[1]) - 1);
    if (/day[\s-]*(long|trip|tour)|ডে[\s-]*(লং|ট্রিপ|ট্যুর)|দিনব্যাপী|সারাদিন|সারা দিন/.test(s)) return 0;
    if (/\d\s*:?\d*\s*(am|pm)\b[\s\S]*\d\s*:?\d*\s*(am|pm)\b/.test(s) || /সকাল[\s\S]*(সন্ধ্যা|বিকাল|বিকেল|রাত)/.test(s)) return 0;
  }
  return null;
}
