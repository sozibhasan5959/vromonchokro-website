/**
 * Room prices, shared by the website (to show the price) and the server (which works it out again when the guest books).
 *
 * Two ways to price a room:
 *  - 'room':   one price per room per night (resorts).
 *  - 'person': a price per person per night that depends on how many people share the room (houseboats):
 *              e.g. 2 people 3,800 each … 8 people 2,300 each. Fewer people than the smallest tier pay as that tier
 *              (1 person in a "from 2" room pays for 2).
 * Children: up to `child_free_age` free, up to `child_reduced_age` pay `child_price` per night, older pay as adults.
 * Day-long trip (same check-in and check-out): the room's day rate when it has one, else one night's price.
 * Shared room: a guest or a small party books seats in a room that strangers of the same group type share.
 */

export type Rate = { g: number; p: number };
export type ShareKind = 'male' | 'female' | 'mixed';
export const SHARE_KINDS: ShareKind[] = ['male', 'female', 'mixed'];

export type PricingFields = {
  pricing_mode?: string | null; person_rates?: string | Rate[] | null; discount_pct?: number | string | null;
  child_free_age?: number | string | null; child_reduced_age?: number | string | null; child_price?: number | string | null;
  allow_share?: number | boolean | null; share_price?: number | string | null; share_kinds?: string | null; max_guests?: number | string | null;
  day_price?: number | string | null;
};

/** Cleaned pricing of one room. */
export type Pricing = {
  mode: 'room' | 'person'; rates: Rate[]; discount: number; maxGuests: number | null;
  childFree: number | null; childReduced: number | null; childPrice: number | null;
  share: boolean; sharePrice: number | null; shareKinds: ShareKind[];
};

const int = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.floor(n) : NaN; };

export function parseRates(raw: unknown): Rate[] {
  let v: unknown = raw;
  if (typeof raw === 'string') { try { v = JSON.parse(raw || '[]'); } catch { v = []; } }
  if (!Array.isArray(v)) return [];
  const map = new Map<number, number>();
  for (const r of v.slice(0, 60)) {
    const g = int((r as Rate)?.g), p = Number((r as Rate)?.p);
    if (g >= 1 && g <= 100 && Number.isFinite(p) && p > 0 && p <= 10_000_000) map.set(g, Math.round(p * 100) / 100);
  }
  return [...map].map(([g, p]) => ({ g, p })).sort((a, b) => a.g - b.g);
}

export function pricingOf(r: PricingFields): Pricing {
  const rates = parseRates(r.person_rates);
  const age = (v: unknown) => { const n = int(v); return n >= 0 && n <= 17 ? n : null; };
  const childFree = age(r.child_free_age);
  let childReduced = age(r.child_reduced_age);
  if (childReduced !== null && childFree !== null && childReduced <= childFree) childReduced = null;
  const cp = Number(r.child_price);
  const sp = Number(r.share_price);
  const kinds = String(r.share_kinds || SHARE_KINDS.join(',')).split(',').map((s) => s.trim()).filter((s): s is ShareKind => (SHARE_KINDS as string[]).includes(s));
  const mode = r.pricing_mode === 'person' && rates.length ? 'person' : 'room';
  const max = int(r.max_guests);
  return {
    mode, rates, discount: Math.min(90, Math.max(0, int(r.discount_pct) || 0)), maxGuests: max > 0 ? max : null,
    childFree, childReduced: childReduced !== null ? childReduced : null, childPrice: childReduced !== null && cp >= 0 && Number.isFinite(cp) && r.child_price !== null && r.child_price !== '' ? cp : null,
    share: mode === 'person' && !!Number(r.allow_share) && kinds.length > 0, sharePrice: sp > 0 ? sp : null, shareKinds: kinds,
  };
}

/** The room's day-trip rate (final price: per room, or per person), or null when it has none. */
export const dayRateOf = (r: { day_price?: number | string | null }) => { const n = Number(r.day_price); return Number.isFinite(n) && n > 0 ? n : null; };

/**
 * Per-person pricing on a day-long trip: every paying guest pays the flat day rate, alone or in a group and in a shared
 * room too. A child never pays more than an adult.
 */
export function forDay<T extends Pick<Pricing, 'rates' | 'discount' | 'childPrice' | 'sharePrice'>>(pr: T, day: number): T {
  return { ...pr, rates: [{ g: 1, p: day }], discount: 0, sharePrice: day, childPrice: pr.childPrice === null ? null : Math.min(pr.childPrice, day) };
}

/** A room's pricing for a stay: the day rate applies on day trips only. */
export function stayPricing(r: PricingFields, dayTrip: boolean): Pricing {
  const pr = pricingOf(r), day = dayRateOf(r);
  return dayTrip && day && pr.mode === 'person' ? forDay(pr, day) : pr;
}

/** Price after the room's discount, rounded to whole taka. */
export const discounted = (p: number, pct: number) => Math.round(p * (100 - pct) / 100);

/** Per-person rate for `g` people in one room: the tier for that many people, or the closest smaller tier. */
export function rateFor(pr: Pick<Pricing, 'rates' | 'discount'>, g: number): { rate: number; full: number; billed: number } {
  const rates = pr.rates;
  if (!rates.length) return { rate: 0, full: 0, billed: g };
  const min = rates[0];
  if (g <= min.g) return { rate: discounted(min.p, pr.discount), full: min.p, billed: min.g };
  let hit = min;
  for (const r of rates) if (r.g <= g) hit = r;
  return { rate: discounted(hit.p, pr.discount), full: hit.p, billed: g };
}

/** People spread as evenly as possible over `units` rooms: 9 over 2 → [5, 4]. */
export function spread(people: number, units: number): number[] {
  if (units <= 0) return [];
  const base = Math.floor(people / units), extra = people % units;
  return Array.from({ length: units }, (_, i) => base + (i < extra ? 1 : 0));
}

/** Children split into those who pay the child price and those who pay as adults. */
export function childSplit(pr: Pricing, children: number) {
  return pr.childPrice !== null ? { reduced: children, asAdults: 0 } : { reduced: 0, asAdults: children };
}

export type PersonQuote = {
  /** One entry per room unit: people in it, people billed (minimum tier), price each. */
  units: { roomId: number; people: number; billed: number; rate: number; full: number; amount: number }[];
  roomsPerNight: number; childPerNight: number; perNight: number; adults: number; kids: number;
};

/**
 * Price per night for whole rooms priced per person. `units` lists each booked room unit (room id + its pricing),
 * adults (and children who pay as adults) are spread evenly over them; children in the reduced age band pay the child price.
 */
export function quotePerson(units: { roomId: number; pr: Pricing }[], adults: number, kids: number): PersonQuote {
  const pr0 = units[0]?.pr;
  const { reduced, asAdults } = pr0 ? childSplit(pr0, kids) : { reduced: 0, asAdults: kids };
  const people = adults + asAdults;
  const sizes = spread(people, units.length);
  const out = units.map((u, i) => {
    const r = rateFor(u.pr, Math.max(1, sizes[i]));
    return { roomId: u.roomId, people: sizes[i], billed: r.billed, rate: r.rate, full: r.full, amount: r.rate * r.billed };
  });
  const roomsPerNight = out.reduce((s, u) => s + u.amount, 0);
  const childPerNight = reduced * (pr0?.childPrice || 0);
  return { units: out, roomsPerNight, childPerNight, perNight: roomsPerNight + childPerNight, adults: people, kids: reduced };
}

/** Seat price per person per night in a shared room: the set share price, or else the full-group (lowest) rate. */
export function sharePrice(pr: Pricing): number {
  if (pr.sharePrice) return discounted(pr.sharePrice, pr.discount);
  const last = pr.rates[pr.rates.length - 1];
  return last ? discounted(last.p, pr.discount) : 0;
}

export function quoteShare(pr: Pricing, adults: number, kids: number) {
  const { reduced, asAdults } = childSplit(pr, kids);
  const seats = adults + asAdults + reduced;
  const rate = sharePrice(pr);
  const childPerNight = reduced * (pr.childPrice || 0);
  return { seats, rate, adults: adults + asAdults, kids: reduced, roomsPerNight: rate * (adults + asAdults), childPerNight, perNight: rate * (adults + asAdults) + childPerNight };
}

/** Lowest price per person a guest can get in the room (shown as "from"). */
export function lowestPerPerson(pr: Pricing) {
  if (!pr.rates.length) return 0;
  return Math.min(...pr.rates.map((r) => discounted(r.p, pr.discount)), ...(pr.share ? [sharePrice(pr)] : []));
}
