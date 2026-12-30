'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import { dmy } from '@/lib/dates';
import { addDays, nightsOf, type Region, type Stop } from '@/lib/dream';
import { digits, formatMoney, type Locale } from '@/lib/i18n';
import type { PartText } from '@/lib/site-parts';

export type TripPlan = {
  reference: string; name: string; region: Region | null; stops: Stop[]; boarding: string; start: string; flexible: boolean; group: string; couples: number; adults: number; children: number;
  transport: string[]; air: string; stay: string; rooms: number; wish: string; meals: string; wishes: string[]; budget: number; per: 'person' | 'total'; message: string; made: string; cover: string;
};
export type TripBusiness = { name: string; address: string; phone: string; email: string; website: string; logo: string };

const bg = (src: string): CSSProperties => ({ backgroundImage: `url("${src}")`, backgroundSize: 'cover', backgroundPosition: 'center' });
const fill = (x: string, v: Record<string, string | number>) => x.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));

/**
 * The guest's own trip on paper: what they chose on the plan-trip form, with our logo. It only exists for them:
 * drawn in the browser, saved as a PDF by PdfButton (selector ".trip-paper"), never stored in the ERP.
 */
export function TripPaper({ plan: p, text: t, choices: c, business: b, locale }: { plan: TripPlan; text: PartText<'plan'>['paper']; choices: PartText<'choice'>; business: TripBusiness; locale: Locale }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  const n = (x: string | number) => digits(x, locale);
  const nights = nightsOf(p.stops);
  const people = p.adults + p.children;
  const one = (s: string, x: number) => { const out = fill(s, { n: n(x) }); return locale === 'en' && x === 1 ? out.replace(/children$/, 'child').replace(/s$/, '') : out; };
  const end = p.start ? addDays(p.start, nights) : '';
  const total = p.per === 'person' ? p.budget * people : p.budget;
  const choices = ([
    [t.from, p.boarding], [t.air, c.air[p.air] || ''], [t.by_, p.transport.map((x) => c.by[x] || x).join(', ')],
    [t.stay, c.stay[p.stay] || ''], [t.rooms, p.rooms && nights ? n(p.rooms) : ''], [t.wish, p.wish], [t.meals, c.meals[p.meals] || ''],
  ] as [string, string][]).filter(([, v]) => v);
  const Title = ({ children }: { children: ReactNode }) => <h2 className="font-display text-[19px] font-bold leading-tight text-[#1d2142]">{children}</h2>;
  const cols = Math.min(p.stops.length, 4);
  // Everything has to fit on one A4 page (1123 px): a full sheet gets a lower photo first, then wishes and the note move to page two.
  const lines = p.message ? p.message.split('\n').reduce((a, l) => a + Math.max(1, Math.ceil(l.length / 78)), 0) : 0;
  const extra = (p.wishes.length ? 56 + 29 * Math.ceil(p.wishes.length / 2) : 0) + (lines ? 52 + 23 * lines : 0);
  const size = (row: number) => 80 + 48 + 80 * Math.ceil(p.stops.length / cols) + 24 + Math.max(185, 34 + row * choices.length) + 130 + 118;
  const tight = size(38) + extra + 300 > 1123;
  const base = size(tight ? 34 : 38);
  const long = base + extra + 195 > 1123;
  const coverH = Math.round(Math.min(300, Math.max(195, 1123 - base - (long ? 0 : extra))));
  const more = (
    <>
      {p.wishes.length ? (
        <section className="pt-[22px]">
          <Title>{t.wishes}</Title>
          <ul className="mt-2.5 grid grid-cols-2 gap-x-8 gap-y-1.5">{p.wishes.map((w) => <li key={w} className="flex items-center gap-2.5 text-[#1d2142]"><span className="grid size-[19px] shrink-0 place-items-center rounded-full bg-[#ed1c24] text-white"><Check className="size-[12px]" strokeWidth={3.5} /></span>{c.wish[w] || w}</li>)}</ul>
        </section>
      ) : null}
      {p.message ? <section className="pt-[22px]"><Title>{t.note}</Title><p className="mt-1.5 whitespace-pre-line text-[#393e55]">{p.message}</p></section> : null}
    </>
  );
  const foot = (
    <footer className="mt-auto flex items-end justify-between gap-8 bg-[#1d2142] px-[52px] py-[22px] text-[12.5px] leading-[1.55] text-white">
      <div className="max-w-[360px]"><p className="text-[14px] font-bold">{b.name}</p><p className="text-white/75">{b.address}</p></div>
      <div className="text-right"><p className="text-[14px] font-bold">{b.phone}</p><p className="text-white/75">{[b.email, b.website].filter(Boolean).join('  |  ')}</p></div>
    </footer>
  );
  const sheet: CSSProperties = { width: 794, minHeight: 1123, fontSize: 14.5, lineHeight: 1.5 };

  return createPortal(
    <div aria-hidden className="print-only print-area trip-paper" lang={locale}>
      <style>{'@media screen { .print-only { display: none !important; } } @page { size: A4; margin: 0; } @media print { html, body { background: #fff !important; } body * { visibility: hidden; } .print-area, .print-area * { visibility: visible; } .print-area { position: absolute; inset: 0 auto auto 0; } .inv-sheet { break-after: page; } * { print-color-adjust: exact; -webkit-print-color-adjust: exact; } } .inv-sheet { display: flex; flex-direction: column; background: #fff; color: #161a2e; box-sizing: border-box; overflow: hidden; font-family: "Hind Siliguri", system-ui, sans-serif; }'}</style>
      <div className="inv-sheet" style={sheet}>
        <header className="relative shrink-0 bg-[#1d2142] text-white" style={{ height: coverH, ...(p.cover ? bg(p.cover) : {}) }}>
          <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(18,21,48,.62) 0%, rgba(18,21,48,.25) 42%, rgba(18,21,48,.9) 100%)' }} />
          <div className="relative flex h-full flex-col px-[52px] pb-[26px] pt-[30px]">
            <div className="flex items-start justify-between">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={b.logo} alt="" className="h-[58px] w-auto object-contain" />
              <div className="text-right"><p className="text-[13px] text-white/80">{t.doc}</p><p className="font-display text-[19px] font-bold leading-tight">{p.reference}</p></div>
            </div>
            <div className="mt-auto">
              <h1 className="font-display font-bold leading-[1.12]" style={{ fontSize: coverH < 230 ? 30 : coverH < 280 ? 34 : 42 }}>{p.stops.slice(0, 3).map((s) => s.place).join(', ')}{p.stops.length > 3 ? ` +${n(p.stops.length - 3)}` : ''}</h1>
              <p className="mt-1.5 text-[15px] text-white/85">{p.name ? `${fill(t.by, { name: p.name })}${locale === 'bn' ? '।' : '.'} ` : ''}{p.made ? fill(t.made, { date: n(dmy(p.made)) }) : ''}</p>
            </div>
          </div>
        </header>

        <div className="px-[52px] pt-[26px]">
          <dl className="grid grid-cols-[1.45fr_.8fr_1.1fr] gap-x-7 border-b border-[#e3e5ee] pb-[20px]">
            <div><dt className="text-[13px] text-[#5b6079]">{t.dates}</dt><dd className="text-[16.5px] font-bold leading-snug text-[#1d2142]">{p.start ? `${n(dmy(p.start))}${end !== p.start ? ` – ${n(dmy(end))}` : ''}` : t.noDate}</dd>{p.flexible ? <dd className="text-[13px] text-[#5b6079]">{t.flexible}</dd> : null}</div>
            <div><dt className="text-[13px] text-[#5b6079]">{t.length}</dt><dd className="text-[16.5px] font-bold leading-snug text-[#1d2142]">{nights ? (locale === 'en' && nights === 1 ? '1 night 2 days' : fill(t.nd, { n: n(nights), d: n(nights + 1) })) : t.dayTrip}</dd></div>
            <div><dt className="text-[13px] text-[#5b6079]">{t.people}</dt><dd className="text-[16.5px] font-bold leading-snug text-[#1d2142]">{p.couples ? one(t.couples, p.couples) : one(t.adults, p.adults)}{p.children ? `, ${one(t.children, p.children)}` : ''}</dd>{p.group && !p.couples ? <dd className="text-[13px] text-[#5b6079]">{c.group[p.group] || p.group}</dd> : null}</div>
          </dl>

          <section className="pt-[22px]">
            <Title>{t.route}</Title>
            <ol className="mt-3.5 grid gap-y-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
              {p.stops.map((s, i) => (
                <li key={i} className="relative pr-4">
                  {i < p.stops.length - 1 && (i + 1) % cols ? <span className="absolute left-[20px] right-0 top-[6px] border-t-2 border-dotted border-[#b9bdd2]" /> : null}
                  <span className="relative block size-[14px] rounded-full bg-[#ed1c24]" />
                  <span className="mt-2 block text-[17px] font-bold leading-snug text-[#1d2142]">{s.place}</span>
                  <span className="block text-[13.5px] text-[#5b6079]">{s.nights ? (locale === 'en' ? `${s.nights} night${s.nights > 1 ? 's' : ''}` : `${n(s.nights)} রাত`) : t.dayVisit}</span>
                </li>
              ))}
            </ol>
          </section>

          <div className="mt-[24px] grid grid-cols-[minmax(0,1fr)_250px] items-start gap-9">
            <section>
              {choices.length ? <><Title>{t.choices}</Title><dl className="mt-2">{choices.map(([k, v]) => <div key={k} className="grid grid-cols-[124px_minmax(0,1fr)] gap-3 border-b border-[#eef0f5] " style={{ paddingBlock: tight ? 5 : 7 }}><dt className="text-[#5b6079]">{k}</dt><dd className="font-semibold text-[#1d2142]">{v}</dd></div>)}</dl></> : null}
            </section>
            <aside className="rounded-[12px] bg-[#f1f2f8] px-5 py-[18px]">
              <p className="text-[13.5px] text-[#5b6079]">{t.budget}</p>
              {p.budget ? (
                <>
                  <p className="font-display text-[31px] font-bold leading-[1.15] text-[#ed1c24]">{formatMoney(p.budget, 'BDT', locale)}</p>
                  <p className="text-[#393e55]">{p.per === 'person' ? t.perPerson : t.whole}</p>
                  {p.per === 'person' && people > 1 ? <p className="mt-2.5 border-t border-[#d8dbe8] pt-2.5 font-bold text-[#1d2142]">{fill(t.totalFor, { n: n(people), sum: formatMoney(total, 'BDT', locale) || '' })}</p> : null}
                </>
              ) : <p className="mt-1 font-semibold leading-snug text-[#1d2142]">{t.noBudget}</p>}
            </aside>
          </div>

          {long ? null : more}

          <section className="mb-[24px] mt-[24px] border-l-[3px] border-[#ed1c24] pl-4">
            <p className="font-bold text-[#1d2142]">{t.next}</p><p className="text-[#393e55]">{t.nextText}</p>
            <p className="mt-1.5 text-[12.5px] text-[#5b6079]">{t.legal}</p>
          </section>
        </div>
        {foot}
      </div>
      {long ? (
        <div className="inv-sheet" style={sheet}>
          <div className="px-[52px] pb-[30px] pt-[44px]"><p className="text-[13px] text-[#5b6079]">{p.reference}</p>{more}</div>
          {foot}
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
