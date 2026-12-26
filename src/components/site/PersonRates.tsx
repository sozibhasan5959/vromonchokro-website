import { Baby, Users } from 'lucide-react';
import { cn } from '@/lib/cn';
import { digits, type Locale } from '@/lib/i18n';
import { discounted, type Rate } from '@/lib/room-pricing';
import type { Dict } from '@/lib/dictionary';

export type RoomPricingInfo = {
  rates: Rate[]; discount: number; child_free: number | null; child_reduced: number | null; child_price: number | null;
  /** Flat day-trip rate instead of the group tiers. */
  day?: boolean;
  share: { price: number; kinds: ('male' | 'female' | 'mixed')[]; seats: Record<string, number[]> } | null;
};

/** Lowest price per person a guest can get (full group, or a shared bed). */
export function lowestOf(p: RoomPricingInfo) {
  return Math.min(...p.rates.map((r) => discounted(r.p, p.discount)), ...(p.share ? [p.share.price] : []));
}

/**
 * The houseboat price list: how many people share the room and what each pays, biggest group first
 * (the full-group price is the lowest), plus the child prices.
 */
export function PersonRates({ p, t, locale, money, maxGuests, compact }: { p: RoomPricingInfo; t: Dict; locale: Locale; money: (n: number) => string; maxGuests: number | null; compact?: boolean }) {
  const n = (x: number) => digits(x, locale);
  const rows = [...p.rates].reverse();
  const top = rows[0]?.g;
  const min = p.rates[0]?.g || 1;
  const kids = p.child_reduced !== null && p.child_price !== null ? (
    <p className="mt-1 flex gap-1.5 text-xs text-ink-700"><Baby aria-hidden className="mt-0.5 size-3.5 shrink-0 text-forest-700" />
      {t.ppChildren.replace('{free}', n(p.child_free ?? 0)).replace('{reduced}', n(p.child_reduced)).replace('{price}', money(p.child_price))}</p>
  ) : null;
  if (p.day) {
    return (
      <div className={cn('rounded-xl bg-sand-50 ring-1 ring-sand-200', compact ? 'p-3' : 'p-4')} data-testid="day-rates">
        <p className="flex items-center gap-1.5 text-sm font-bold text-forest-950"><Users aria-hidden className="size-3.5 text-forest-700" />{t.dayRateEach.replace('{price}', money(p.rates[0].p))}</p>
        {kids}
      </div>
    );
  }
  return (
    <div className={cn('rounded-xl bg-sand-50 ring-1 ring-sand-200', compact ? 'p-3' : 'p-4')} data-testid="person-rates">
      <p className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase tracking-wide text-ink-500">
        <span className="inline-flex items-center gap-1.5"><Users aria-hidden className="size-3.5 text-forest-700" />{t.ppTableTitle}</span>
        {p.discount ? <span className="rounded-full bg-ember-600 px-2 py-0.5 text-[11px] text-white">{t.ppOff.replace('{n}', n(p.discount))}</span> : null}
      </p>
      <ul className={cn('mt-2 grid gap-x-4 gap-y-1', compact ? 'grid-cols-2 sm:grid-cols-3' : 'sm:grid-cols-2')}>
        {rows.map((r) => (
          <li key={r.g} className={cn('flex items-baseline justify-between gap-2 rounded-md px-2 py-1 text-sm', r.g === top && maxGuests && r.g >= maxGuests ? 'bg-forest-800 text-white' : 'text-ink-800')} data-testid="rate-row">
            <span>{t.ppPeople.replace('{n}', n(r.g))}{r.g === top && maxGuests && r.g >= maxGuests ? <span className="ml-1 text-[11px] font-semibold opacity-80">· {t.ppFullGroup}</span> : null}</span>
            <span className="whitespace-nowrap font-bold">{p.discount ? <s className="mr-1 text-[11px] font-normal opacity-60">{money(r.p)}</s> : null}{money(discounted(r.p, p.discount))}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-ink-500">{t.ppPerPerson} · {t.ppPerNight}{min > 1 ? ` · ${t.ppMinNote.replaceAll('{n}', n(min))}` : ''}</p>
      {kids}
    </div>
  );
}
