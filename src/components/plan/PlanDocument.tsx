'use client';

import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { dmy } from '@/lib/dates';
import { addDays, GROUP_LABEL, TIMES_LABEL, tripLength, UNIT_LABEL, type PlanView } from '@/lib/dream';
import { digits, formatMoney } from '@/lib/i18n';
import type { PlanBusiness } from '@/lib/server/dream';

export type PlanDoc = { planNo: string; date: string; validUntil: string | null; title: string; name: string; lang: 'bn' | 'en'; view: PlanView; business: PlanBusiness };

const TEXT = {
  bn: {
    doc: 'ট্যুর প্ল্যান', date: 'তারিখ', valid: 'এই দাম থাকবে', until: 'পর্যন্ত', for: (n: string) => `${n}-এর জন্য তৈরি`, per: 'জনপ্রতি', total: 'মোট খরচ', totalFor: (n: string) => `${n} জনের মোট`, from: 'শুরু', ask: 'দাম জানানো হবে',
    travel: 'যাত্রা', length: 'সময়', people: 'ভ্রমণকারী', nd: (n: string, d: string) => `${n} রাত ${d} দিন`, d: (d: string) => `${d} দিন`, adults: 'জন বড়', children: 'শিশু', night: 'রাত', dayVisit: 'দিনে ঘোরা', open: 'তারিখ আলোচনা করে',
    days: 'প্রতিদিনের প্ল্যান', day: 'দিন', stay: 'রাতে থাকা', b: 'সকাল', l: 'দুপুর', s: 'রাত', cost: 'খরচের হিসাব', sub: 'সাবটোটাল', disc: 'ছাড়', options: 'অন্য অপশন', optionsSub: 'রুম, রিসোর্ট বা গাড়ির মান অনুযায়ী দাম বদলায়। যেটা পছন্দ, আমাদের জানান।',
    inc: 'প্যাকেজে যা আছে', exc: 'যা নেই', answers: 'আপনার প্রশ্নের উত্তর', book: 'বুকিং করতে', adv: (p: string) => `অগ্রিম ${p}%`, rest: 'বাকি টাকা', ref: (n: string) => `টাকা পাঠিয়ে ${n} নম্বর লিখে আমাদের জানান।`, note: 'মনে রাখবেন', terms: 'শর্ত', page: 'পাতা', back: 'ফেরা',
  },
  en: {
    doc: 'Tour plan', date: 'Date', valid: 'Price holds until', until: '', for: (n: string) => `Made for ${n}`, per: 'per person', total: 'Total cost', totalFor: (n: string) => `Total for ${n}`, from: 'from', ask: 'Price to be told',
    travel: 'Travel date', length: 'Length', people: 'Travellers', nd: (n: string, d: string) => `${n} night${n === '1' ? '' : 's'} ${d} days`, d: (d: string) => (d === '1' ? 'Day trip' : `${d} days`), adults: 'adults', children: 'children', night: 'nights', dayVisit: 'day visit', open: 'To be decided together',
    days: 'Day by day', day: 'Day', stay: 'Stay', b: 'Breakfast', l: 'Lunch', s: 'Dinner', cost: 'What it costs', sub: 'Subtotal', disc: 'Discount', options: 'Other options', optionsSub: 'The price changes with the room, resort or vehicle. Tell us which one you like.',
    inc: 'Included', exc: 'Not included', answers: 'Answers to your questions', book: 'How to book', adv: (p: string) => `Advance ${p}%`, rest: 'Rest', ref: (n: string) => `After paying, tell us the number ${n}.`, note: 'Please note', terms: 'Terms', page: 'Page', back: 'Return',
  },
};
const WEEK = { bn: ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'], en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] };

const bg = (src: string): CSSProperties => ({ backgroundImage: `url("${src}")`, backgroundSize: 'cover', backgroundPosition: 'center' });

/** The road of this trip: hollow ring where it starts and ends, red stop for every place. */
function Road({ v, lang }: { v: PlanView; lang: 'bn' | 'en' }) {
  const L = TEXT[lang];
  if (!v.stops.length) return null;
  const points = [...(v.boarding ? [{ label: v.boarding, sub: '', end: true }] : []), ...v.stops.map((s) => ({ label: s.place, sub: s.nights ? `${digits(s.nights, lang)} ${lang === 'en' && s.nights === 1 ? 'night' : L.night}` : L.dayVisit, end: false })), ...(v.ret ? [{ label: v.ret, sub: L.back, end: true }] : [])];
  // Many stops need two lines on paper.
  const cols = points.length > 6 ? Math.ceil(points.length / 2) : points.length;
  return (
    <ol className="flex flex-col gap-3 @xl:grid @xl:gap-y-5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {points.map((p, i) => (
        <li key={i} className="relative pl-7 @xl:pl-0 @xl:pr-3">
          {i < points.length - 1 ? <span aria-hidden className={cn('absolute left-[6px] top-4 h-[calc(100%+4px)] border-l-2 border-dotted border-[#b9bdd2] @xl:left-[18px] @xl:right-0 @xl:top-[6px] @xl:h-0 @xl:border-l-0 @xl:border-t-2', (i + 1) % cols === 0 && '@xl:hidden')} /> : null}
          <span aria-hidden className={cn('absolute left-0 top-1.5 box-border block size-[14px] rounded-full @xl:static', p.end ? 'border-[3px] border-[#1d2142] bg-white' : 'bg-[#ed1c24]')} />
          <span className="block font-semibold leading-snug text-[#1d2142] @xl:mt-2">{p.label}</span>
          {p.sub ? <span className="block text-[.88em] text-[#5b6079]">{p.sub}</span> : null}
        </li>
      ))}
    </ol>
  );
}

type Block = { key: string; node: ReactNode; /** Never leave this at the foot of a page: it belongs to what follows. */ keep?: boolean };

const Head = ({ children, sub }: { children: ReactNode; sub?: string }) => (
  <div className="pb-2.5 pt-7"><h2 className="font-display text-[1.5em] font-bold leading-tight text-[#1d2142]">{children}</h2>{sub ? <p className="mt-1 text-[#5b6079]">{sub}</p> : null}</div>
);

function buildBlocks(p: PlanDoc): Block[] {
  const { view: v, lang, business: biz } = p;
  const L = TEXT[lang];
  const n = (x: string | number) => digits(x, lang);
  const tk = (x: number) => formatMoney(x, 'BDT', lang);
  const len = tripLength(v);
  const out: Block[] = [];

  const best = v.options.length ? [...v.options].sort((a, b) => a.price - b.price)[0] : null;
  out.push({
    key: 'top', node: (
      <div>
        <div className="grid gap-6 @xl:grid-cols-[minmax(0,1fr)_236px] @xl:items-start">
          <div className="min-w-0">
            {p.name ? <p className="text-[1.05em] text-[#5b6079]">{L.for(p.name)}</p> : null}
            <h1 className="mt-1 font-display text-[2.25em] font-bold leading-[1.12] text-[#1d2142] @xl:text-[2.7em]">{p.title}</h1>
            {v.intro ? <p className="mt-3 max-w-[62ch] whitespace-pre-line leading-relaxed text-[#393e55]">{v.intro}</p> : null}
          </div>
          <div className="rounded-[10px] bg-[#1d2142] px-5 py-4 text-white" data-testid="plan-price">
            {v.total > 0 ? (
              <>
                {v.people > 1 ? <><p className="font-display text-[2.05em] font-bold leading-none tabular-nums">{tk(v.perPerson)}</p><p className="mt-1.5 text-white/75">{L.per}</p>
                  <p className="mt-3 border-t border-white/20 pt-2.5">{L.totalFor(n(v.people))}<span className="block font-display text-[1.25em] font-bold tabular-nums">{tk(v.total)}</span></p></>
                  : <><p className="font-display text-[2.05em] font-bold leading-none tabular-nums">{tk(v.total)}</p><p className="mt-1.5 text-white/75">{L.total}</p></>}
              </>
            ) : best && best.price > 0 ? <><p className="text-white/75">{L.from}</p><p className="font-display text-[2.05em] font-bold leading-tight tabular-nums">{tk(best.price)}</p><p className="text-white/75">{best.per === 'person' ? L.per : L.total}</p></>
              : <p className="font-display text-[1.25em] font-bold">{L.ask}</p>}
            {p.validUntil ? <p className="mt-3 text-[.86em] text-white/75">{lang === 'bn' ? `${L.valid} ${n(dmy(p.validUntil))} ${L.until}` : `${L.valid} ${dmy(p.validUntil)}`}</p> : null}
          </div>
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-[#e3e5ee] py-4 @xl:grid-cols-3">
          <div><dt className="text-[.88em] text-[#5b6079]">{L.travel}</dt><dd className="font-semibold text-[#1d2142]">{v.start ? `${n(dmy(v.start))}${v.end && v.end !== v.start ? ` – ${n(dmy(v.end))}` : ''}` : L.open}</dd></div>
          {len.days ? <div><dt className="text-[.88em] text-[#5b6079]">{L.length}</dt><dd className="font-semibold text-[#1d2142]">{len.nights ? L.nd(n(len.nights), n(len.days)) : L.d(n(len.days))}</dd></div> : null}
          <div><dt className="text-[.88em] text-[#5b6079]">{L.people}</dt><dd className="font-semibold text-[#1d2142]">{n(v.adults)} {lang === 'en' && v.adults === 1 ? 'adult' : L.adults}{v.children ? `, ${n(v.children)} ${lang === 'en' && v.children === 1 ? 'child' : L.children}` : ''}</dd></div>
        </dl>
        {v.stops.length ? <div className="pt-6"><Road v={v} lang={lang} /></div> : null}
      </div>
    ),
  });

  if (v.days.length) {
    out.push({ key: 'days', keep: true, node: <Head>{L.days}</Head> });
    v.days.forEach((d, i) => {
      const date = v.start ? addDays(v.start, i) : '';
      const meals = [[L.b, d.b], [L.l, d.l], [L.s, d.d]].filter(([, x]) => x);
      out.push({
        key: `day${i}`, node: (
          <div className="grid grid-cols-[52px_minmax(0,1fr)] gap-x-4 @xl:grid-cols-[92px_minmax(0,1fr)]">
            <div className={cn('relative border-r-2 pr-4 pt-0.5 text-right', i === v.days.length - 1 ? 'border-transparent' : 'border-[#e3e5ee]')}>
              <span aria-hidden className="absolute -right-[6px] top-[9px] size-[10px] rounded-full bg-[#ed1c24]" />
              <span className="block font-display text-[1.25em] font-bold leading-tight text-[#1d2142]"><span className="hidden @xl:inline">{L.day} </span>{n(i + 1)}</span>
              {date ? <span className="hidden text-[.84em] leading-tight text-[#5b6079] @xl:block">{WEEK[lang][new Date(`${date}T00:00:00Z`).getUTCDay()]}<br />{n(dmy(date))}</span> : null}
            </div>
            <div className="min-w-0 pb-4">
              <h3 className="font-display text-[1.18em] font-bold leading-snug text-[#1d2142]">{d.title || d.place || `${L.day} ${n(i + 1)}`}</h3>
              {date ? <p className="text-[.86em] text-[#5b6079] @xl:hidden">{WEEK[lang][new Date(`${date}T00:00:00Z`).getUTCDay()]}, {n(dmy(date))}</p> : null}
              {d.text ? <p className="mt-1 whitespace-pre-line leading-relaxed text-[#393e55]">{d.text}</p> : null}
              {meals.length || d.stay ? (
                <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[.94em]">
                  {meals.map(([k, x]) => <div key={k} className="flex gap-1.5"><dt className="text-[#5b6079]">{k}:</dt><dd className="font-medium text-[#1d2142]">{x}</dd></div>)}
                  {d.stay ? <div className="flex gap-1.5"><dt className="text-[#5b6079]">{L.stay}:</dt><dd className="font-medium text-[#1d2142]">{d.stay}</dd></div> : null}
                </dl>
              ) : null}
            </div>
          </div>
        ),
      });
    });
  }

  if (v.groups.length) {
    out.push({ key: 'cost', keep: true, node: <Head>{L.cost}</Head> });
    const many = v.groups.length > 1;
    v.groups.forEach((g, gi) => {
      out.push({ key: `g${g.g}`, keep: true, node: <div className="flex items-baseline justify-between gap-4 border-b-2 border-[#1d2142] pb-1.5 pt-3 font-semibold text-[#1d2142]"><span>{GROUP_LABEL[g.g][lang]}</span>{many && g.sum !== null ? <span className="tabular-nums">{tk(g.sum)}</span> : null}</div> });
      g.items.forEach((i, k) => {
        const parts = [i.qty !== 1 || i.unit !== 'item' ? `${n(i.qty)} ${UNIT_LABEL[i.unit][lang]}${lang === 'en' && i.qty !== 1 ? 's' : ''}` : '', i.times !== 1 || i.g === 'stay' ? `${n(i.times)} ${TIMES_LABEL[i.g][lang]}${lang === 'en' && i.times !== 1 ? 's' : ''}` : ''].filter(Boolean);
        out.push({
          key: `g${g.g}-${k}`, keep: k === g.items.length - 1 && gi === v.groups.length - 1, // the last line stays with the total
          node: (
            <div className="flex items-baseline justify-between gap-4 border-b border-[#e3e5ee] py-1.5">
              <div className="min-w-0"><p className="font-medium text-[#1d2142]">{i.title}</p><p className="text-[.9em] text-[#5b6079]">{[i.note, i.amount !== null && i.rate ? `${parts.length ? `${parts.join(' × ')} × ` : ''}${tk(i.rate)}` : parts.join(' × ')].filter(Boolean).join(', ')}</p></div>
              {i.amount !== null ? <span className="shrink-0 font-semibold tabular-nums text-[#1d2142]">{tk(i.amount)}</span> : null}
            </div>
          ),
        });
      });
    });
    out.push({
      key: 'sum', node: (
        <div className="ml-auto w-full max-w-[340px] pt-3">
          {v.discount ? <><p className="flex justify-between gap-4 py-0.5 text-[#393e55]"><span>{L.sub}</span><span className="tabular-nums">{tk(v.subtotal)}</span></p>
            <p className="flex justify-between gap-4 py-0.5 text-[#393e55]"><span>{L.disc}{v.discount_note ? ` (${v.discount_note})` : ''}</span><span className="tabular-nums">– {tk(v.discount)}</span></p></> : null}
          <p className="flex items-baseline justify-between gap-4 pt-1 font-display text-[1.35em] font-bold text-[#1d2142]"><span>{L.total}</span><span className="tabular-nums">{tk(v.total)}</span></p>
          {v.people > 1 ? <p className="flex justify-between gap-4 text-[#5b6079]"><span>{L.per}</span><span className="font-semibold tabular-nums">{tk(v.perPerson)}</span></p> : null}
        </div>
      ),
    });
  }

  if (v.options.length) {
    out.push({ key: 'opt', keep: true, node: <Head sub={L.optionsSub}>{L.options}</Head> });
    v.options.forEach((o, i) => out.push({
      key: `opt${i}`, node: (
        <div className="flex items-baseline justify-between gap-4 border-t border-[#e3e5ee] py-2.5"><div className="min-w-0"><p className="font-semibold text-[#1d2142]">{o.title}</p>{o.note ? <p className="text-[.92em] text-[#5b6079]">{o.note}</p> : null}</div>
          <p className="shrink-0 text-right font-display text-[1.15em] font-bold tabular-nums text-[#1d2142]">{tk(o.price)}<span className="block font-sans text-[.72em] font-normal text-[#5b6079]">{o.per === 'person' ? L.per : L.total}</span></p></div>
      ),
    }));
  }

  // In and out side by side, cut into strips so a long list can go on to the next page.
  if (v.includes.length || v.excludes.length) {
    const STRIP = 5;
    const rows = Math.max(v.includes.length, v.excludes.length);
    const col = (list: string[], ok: boolean) => <ul className="space-y-1.5">{list.map((x, i) => <li key={i} className="flex gap-2.5 leading-snug"><span aria-hidden className={cn('mt-[3px] grid size-[17px] shrink-0 place-items-center rounded-full', ok ? 'bg-[#1d2142] text-white' : 'bg-[#eceef4] text-[#5b6079]')}>{ok ? <Check size={11} strokeWidth={3.5} /> : <X size={11} strokeWidth={3} />}</span><span className={ok ? 'text-[#1d2142]' : 'text-[#5b6079]'}>{x}</span></li>)}</ul>;
    const both = v.includes.length > 0 && v.excludes.length > 0;
    const h = (t: string) => <h2 className="mb-3 font-display text-[1.5em] font-bold leading-tight text-[#1d2142]">{t}</h2>;
    for (let r = 0; r < rows; r += STRIP) {
      const a = v.includes.slice(r, r + STRIP), b = v.excludes.slice(r, r + STRIP);
      out.push({
        key: `inc${r}`, node: (
          <div className={cn('grid gap-x-10 gap-y-6', both && 'grid-cols-1 @xl:grid-cols-2', r ? 'pt-1.5' : 'pt-7')}>
            {v.includes.length ? <div className={cn(!a.length && 'hidden @xl:block')}>{r ? null : h(L.inc)}{col(a, true)}</div> : null}
            {v.excludes.length ? <div className={cn(!b.length && 'hidden @xl:block')}>{r ? null : h(L.exc)}{col(b, false)}</div> : null}
          </div>
        ),
      });
    }
  }

  const answers = v.answers.filter((a) => a.q && a.a);
  if (answers.length) {
    out.push({ key: 'ans', keep: true, node: <Head>{L.answers}</Head> });
    answers.forEach((a, i) => out.push({ key: `ans${i}`, node: <div className="pb-4"><p className="font-semibold leading-snug text-[#1d2142]">{a.q}</p><p className="mt-0.5 whitespace-pre-line leading-relaxed text-[#393e55]">{a.a}</p></div> }));
  }

  const methods = v.methods ? biz.methods : [];
  if ((v.advance > 0 && v.total > 0) || methods.length) {
    out.push({
      key: 'pay', node: (
        <div><Head>{L.book}</Head>
          <div className="rounded-[10px] bg-[#f3f4f9] px-5 py-4">
            {v.advance > 0 && v.total > 0 ? <p className="flex flex-wrap items-baseline gap-x-8 gap-y-1"><span>{L.adv(n(v.advance))} <strong className="font-display text-[1.35em] tabular-nums text-[#1d2142]">{tk(v.advanceSum)}</strong></span>{v.total > v.advanceSum ? <span>{L.rest} <strong className="font-display text-[1.35em] tabular-nums text-[#1d2142]">{tk(v.total - v.advanceSum)}</strong></span> : null}</p> : null}
            {methods.length ? (
              <><dl className={cn('grid gap-x-8 gap-y-3 @xl:grid-cols-2', v.advance > 0 && v.total > 0 && 'mt-3 border-t border-[#d9dce8] pt-3')}>
                {methods.map((m) => <div key={m.title}><dt className="font-semibold text-[#1d2142]">{m.title}</dt>{m.details.map(([k, x]) => <dd key={k} className="text-[.95em] text-[#393e55]">{k}: <span className="font-semibold tabular-nums text-[#1d2142]">{x}</span></dd>)}</div>)}
              </dl><p className="mt-3 text-[.92em] text-[#5b6079]">{L.ref(p.planNo)}</p></>
            ) : null}
          </div>
        </div>
      ),
    });
  }
  if (v.note) out.push({ key: 'note', node: <div className="pt-5"><div className="border-l-[3px] border-[#ed1c24] pl-4"><p className="font-semibold text-[#1d2142]">{L.note}</p><p className="mt-0.5 whitespace-pre-line leading-relaxed text-[#393e55]">{v.note}</p></div></div> });
  if (v.terms.length) {
    out.push({ key: 'terms', keep: true, node: <div className="pb-1.5 pt-5"><h2 className="font-semibold text-[#1d2142]">{L.terms}</h2></div> });
    v.terms.forEach((x, i) => out.push({ key: `term${i}`, node: <p className="flex gap-2.5 pb-1 text-[.92em] leading-snug text-[#5b6079]"><span aria-hidden className="mt-[.55em] size-1 shrink-0 rounded-full bg-[#5b6079]" />{x}</p> }));
  }
  return out;
}

const Logo = ({ biz, className }: { biz: PlanBusiness; className?: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={biz.logo || '/brand/logo-dark.png'} alt={biz.name} className={cn('w-auto object-contain object-left', className)} />
);
const Contact = ({ biz }: { biz: PlanBusiness }) => <>{[biz.phone, biz.email, biz.website].filter(Boolean).map((x) => <span key={x}>{x}</span>)}</>;

/** The plan as one flowing page: what the guest opens from the link, on any screen. */
export function PlanWeb({ doc }: { doc: PlanDoc }) {
  const L = TEXT[doc.lang];
  const blocks = useMemo(() => buildBlocks(doc), [doc]);
  return (
    <article className="overflow-hidden rounded-2xl bg-white text-[16px] text-[#161a2e] shadow-[0_24px_60px_-34px_rgba(18,21,48,.5)]" data-testid="plan-web">
      <header className="flex items-center justify-between gap-4 px-5 py-4 sm:px-10"><Logo biz={doc.business} className="h-10 sm:h-12" /><p className="text-right text-sm leading-snug text-[#5b6079]"><strong className="block text-[#1d2142]">{L.doc} {doc.planNo}</strong>{digits(dmy(doc.date), doc.lang)}</p></header>
      {doc.view.cover ? <div role="presentation" className="h-52 bg-[#1d2142] sm:h-80" style={bg(doc.view.cover)} /> : null}
      <div className="@container px-5 pb-10 pt-7 sm:px-10">{blocks.map((b) => <div key={b.key}>{b.node}</div>)}</div>
      <footer className="border-t border-[#e3e5ee] px-5 py-5 text-sm text-[#5b6079] sm:px-10"><strong className="text-[#1d2142]">{doc.business.name}</strong><p className="mt-1">{doc.business.address}</p><p className="mt-1 flex flex-wrap gap-x-5"><Contact biz={doc.business} /></p></footer>
    </article>
  );
}

const W = 794, H = 1123, PAD = 54, FOOT = 74, COVER = 250, HEAD = 84, NEXT = 74;

function Pages({ doc, blocks, pages }: { doc: PlanDoc; blocks: Block[]; pages: number[][] }) {
  const L = TEXT[doc.lang];
  return pages.map((ids, i) => (
    <div key={i} className="inv-sheet plan-sheet" style={{ width: W, height: H, minHeight: H, padding: 0, fontSize: 14, lineHeight: 1.5 }}>
      {i === 0 ? (
        <><div className="flex shrink-0 items-center justify-between" style={{ height: HEAD, padding: `0 ${PAD}px` }}><Logo biz={doc.business} className="h-[46px]" /><p className="text-right text-[13px] leading-snug text-[#5b6079]"><strong className="block text-[15px] text-[#1d2142]">{L.doc} {doc.planNo}</strong>{L.date} {digits(dmy(doc.date), doc.lang)}</p></div>
          {doc.view.cover ? <div className="shrink-0 bg-[#1d2142]" style={{ height: COVER, ...bg(doc.view.cover) }} /> : <div className="mx-auto shrink-0 border-t border-[#e3e5ee]" style={{ width: W - PAD * 2 }} />}</>
      ) : <div className="flex shrink-0 items-center justify-between text-[12.5px] text-[#5b6079]" style={{ height: NEXT, padding: `0 ${PAD}px` }}><Logo biz={doc.business} className="h-[28px]" /><span>{doc.title}</span></div>}
      <div className="@container min-h-0 flex-1" style={{ margin: `0 ${PAD}px`, paddingTop: i ? 0 : 26 }}>{ids.map((k, x) => <div key={blocks[k].key} className={x === 0 && i ? 'plan-first' : undefined}>{blocks[k].node}</div>)}</div>
      <div className="flex shrink-0 items-end justify-between gap-6 text-[11.5px] leading-snug text-[#5b6079]" style={{ height: FOOT, padding: `0 ${PAD}px 24px` }}>
        <p><strong className="text-[#1d2142]">{doc.business.name}</strong>{doc.business.address ? <span className="block">{doc.business.address}</span> : null}</p>
        <p className="shrink-0 text-right"><span className="flex justify-end gap-4"><Contact biz={doc.business} /></span><span className="block">{L.page} {digits(i + 1, doc.lang)} / {digits(pages.length, doc.lang)}</span></p>
      </div>
    </div>
  ));
}

/**
 * The plan on A4 sheets. Every part is measured first and then laid out page by page, so nothing is cut in two.
 * `scale` draws a smaller preview; the PDF and the printer always use the full-size copy (`.print-area`).
 */
export function PlanPaper({ doc, scale, preview = true }: { doc: PlanDoc; scale?: number; preview?: boolean }) {
  const blocks = useMemo(() => buildBlocks(doc), [doc]);
  const box = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<number[][]>([]);
  const [fonts, setFonts] = useState(0);
  const [body, setBody] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => { let on = true; setBody(document.body); void document.fonts?.ready.then(() => { if (on) setFonts(1); }); return () => { on = false; }; }, []);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const h = Array.from(el.children).map((c) => (c as HTMLElement).getBoundingClientRect().height);
    const first = H - HEAD - (doc.view.cover ? COVER : 1) - 26 - FOOT - 10, rest = H - NEXT - FOOT - 10;
    const out: number[][] = [[]];
    let used = 0;
    for (let i = 0; i < blocks.length; i++) {
      // A heading goes with the first thing under it.
      let need = h[i];
      for (let j = i; blocks[j].keep && j + 1 < blocks.length; j++) need += h[j + 1];
      if (out[out.length - 1].length && used + need > (out.length === 1 ? first : rest)) { out.push([]); used = 0; }
      out[out.length - 1].push(i); used += h[i];
    }
    setPages((old) => (JSON.stringify(old) === JSON.stringify(out) ? old : out));
  }, [blocks, doc.view.cover, fonts, body]);
  const known = pages.map((p) => p.filter((k) => k < blocks.length)).filter((p) => p.length);
  return (
    <>
      <style>{`.plan-first > div:first-child { padding-top: 0 !important; } .plan-first > div > div:first-child.pt-7 { padding-top: 0 !important; } .plan-sheet { box-shadow: 0 14px 40px -22px rgba(18,21,48,.55); }`}</style>
      {preview ? <div aria-label={TEXT[doc.lang].doc} className="grid justify-center gap-5" style={{ zoom: scale ?? 1 } as CSSProperties} data-testid="plan-preview"><Pages doc={doc} blocks={blocks} pages={known} /></div> : null}
      {/* Straight in the body: a scrolling or closed column around the preview would cut the PDF and the measuring. */}
      {body ? createPortal(<>
      <div aria-hidden className="pointer-events-none fixed left-[-10000px] top-0 overflow-hidden" style={{ visibility: 'hidden' }}>
        <div ref={box} className="@container" style={{ width: W - PAD * 2, fontSize: 14, lineHeight: 1.5, fontFamily: '"Hind Siliguri", system-ui, sans-serif' }}>{blocks.map((b) => <div key={b.key} style={{ display: 'flow-root' }}>{b.node}</div>)}</div>
      </div>
      <div aria-hidden className="print-only print-area"><Pages doc={doc} blocks={blocks} pages={known} /></div>
      </>, body) : null}
    </>
  );
}
