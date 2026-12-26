import { dmy } from '@/lib/dates';
import React from 'react';
import { formatMoney } from '@/lib/i18n';
import type { Bookable, Booking, InvoiceLine } from '@/lib/server/bookings';

export const TEMPLATES = [
  { v: 'signature', l: 'Signature (logo side band, recommended)' },
  { v: 'classic', l: 'Classic (bordered, formal)' },
  { v: 'modern', l: 'Modern (green header band)' },
  { v: 'compact', l: 'Compact (minimal, fits A5)' },
] as const;
export const PAPERS = [
  { v: 'A4', l: 'A4 (210 × 297 mm)', w: 210, h: 297 },
  { v: 'A5', l: 'A5 (148 × 210 mm)', w: 148, h: 210 },
  { v: 'Letter', l: 'US Letter (216 × 279 mm)', w: 216, h: 279 },
] as const;
export type Template = (typeof TEMPLATES)[number]['v'];
export type Paper = (typeof PAPERS)[number]['v'];
export type Copy = 'customer' | 'office';
export type InvLang = 'en' | 'bn';

export type InvoiceData = {
  b: Booking;
  item: Bookable | null;
  totals: { lines: InvoiceLine[]; subtotal: number; discount: number; total: number; paid: number; due: number };
  payments: Booking[];
  business: { name: string; address: string; phone: string; email: string; website: string; logo: string };
  terms: string;
  footer: string;
  signature: string;
  staff?: { received?: string | null; assigned?: string | null; confirmed?: string | null };
  methods?: { title: string; details: [string, string][] }[];
};

const L = {
  en: {
    invoice: 'INVOICE', customerCopy: 'CUSTOMER COPY', officeCopy: 'OFFICE COPY', no: 'Invoice no.', date: 'Issue date', status: 'Booking status', pay: 'Payment',
    billTo: 'Billed to', trip: 'Booking details', item: 'Description', qty: 'Qty', rate: 'Rate', amount: 'Amount', subtotal: 'Subtotal', discount: 'Discount',
    total: 'Total', paid: 'Paid', due: 'Balance due', payments: 'Payments received', method: 'Method', trx: 'Transaction', by: 'Confirmed by', terms: 'Terms & notes',
    sigCustomer: 'Customer signature', service: 'Service', package: 'Package', location: 'Location', duration: 'Duration', checkIn: 'Check-in', checkOut: 'Check-out', travel: 'Travel date', ret: 'Return date',
    nights: 'Nights', guests: 'Guests', rooms: 'Rooms', adults: 'adults', children: 'children', phone: 'Phone', email: 'Email', address: 'Address',
    office: 'Office use', received: 'Received by', handled: 'Handled by', confirmedBy: 'Booking confirmed by', note: 'Internal note', estimate: 'Estimate. Final price to be confirmed by our team.',
    toConfirm: 'To be confirmed', howToPay: 'How to pay', ref: 'Write the invoice number as the payment reference.',
    st: { pending: 'Pending', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled' } as Record<string, string>,
    ps: { unpaid: 'Unpaid', partial: 'Partly paid', paid: 'Paid', refunded: 'Refunded' } as Record<string, string>,
    types: { tour: 'Tour package', event: 'Event', resort: 'Resort stay', houseboat: 'Houseboat', visa: 'Visa service', custom: 'Custom trip' } as Record<string, string>,
    groups: { package: 'Package', rooms: 'Rooms', service: 'Services', food: 'Food', transport: 'Transport', ticket: 'Tickets & activities', other: 'Other' } as Record<string, string>,
    roomNote: (q: string) => { const [r, n] = q.split(' × '); return `${r} room${r === '1' ? '' : 's'} × ${n === 'day' ? 'day trip' : `${n} night${n === '1' ? '' : 's'}`}`; },
    dayTrip: 'Day-long trip',
    per: 'per', thanks: 'Thank you for travelling with us', billed: 'Invoice for', issued: 'Issued',
  },
  bn: {
    invoice: 'ইনভয়েস', customerCopy: 'কাস্টমার কপি', officeCopy: 'অফিস কপি', no: 'ইনভয়েস নং', date: 'তারিখ', status: 'বুকিং স্ট্যাটাস', pay: 'পেমেন্ট',
    billTo: 'গ্রাহক', trip: 'বুকিংয়ের বিবরণ', item: 'বিবরণ', qty: 'পরিমাণ', rate: 'দর', amount: 'টাকা', subtotal: 'সাবটোটাল', discount: 'ছাড়',
    total: 'মোট', paid: 'পরিশোধিত', due: 'বাকি', payments: 'প্রাপ্ত পেমেন্ট', method: 'মাধ্যম', trx: 'ট্রানজেকশন', by: 'নিশ্চিত করেছেন', terms: 'শর্তাবলি ও নোট',
    sigCustomer: 'গ্রাহকের স্বাক্ষর', service: 'সেবা', package: 'প্যাকেজ', location: 'লোকেশন', duration: 'সময়কাল', checkIn: 'চেক-ইন', checkOut: 'চেক-আউট', travel: 'যাত্রার তারিখ', ret: 'ফেরার তারিখ',
    nights: 'রাত', guests: 'অতিথি', rooms: 'রুম', adults: 'প্রাপ্তবয়স্ক', children: 'শিশু', phone: 'ফোন', email: 'ইমেইল', address: 'ঠিকানা',
    office: 'অফিস ব্যবহারের জন্য', received: 'বুকিং গ্রহণ করেছেন', handled: 'দায়িত্বে', confirmedBy: 'বুকিং কনফার্ম করেছেন', note: 'ইন্টারনাল নোট', estimate: 'আনুমানিক মূল্য। চূড়ান্ত মূল্য আমাদের টিম নিশ্চিত করবে।',
    toConfirm: 'নিশ্চিত করা হবে', howToPay: 'পেমেন্টের মাধ্যম', ref: 'পেমেন্টের রেফারেন্সে ইনভয়েস নম্বর লিখুন।',
    st: { pending: 'পেন্ডিং', confirmed: 'কনফার্মড', completed: 'সম্পন্ন', cancelled: 'বাতিল' } as Record<string, string>,
    ps: { unpaid: 'পরিশোধ হয়নি', partial: 'আংশিক পরিশোধ', paid: 'পরিশোধিত', refunded: 'ফেরত' } as Record<string, string>,
    types: { tour: 'ট্যুর প্যাকেজ', event: 'ইভেন্ট', resort: 'রিসোর্ট', houseboat: 'হাউসবোট', visa: 'ভিসা সার্ভিস', custom: 'কাস্টম ট্রিপ' } as Record<string, string>,
    groups: { package: 'প্যাকেজ', rooms: 'রুম', service: 'সার্ভিস', food: 'খাবার', transport: 'যাতায়াত', ticket: 'টিকেট ও অ্যাক্টিভিটি', other: 'অন্যান্য' } as Record<string, string>,
    roomNote: (q: string) => { const [r, n] = q.split(' × '); return `${r}টি রুম × ${n === 'day' ? 'ডে ট্রিপ' : `${n} রাত`}`; },
    dayTrip: 'ডে-লং ট্রিপ',
    per: 'প্রতি', thanks: 'আমাদের সাথে ভ্রমণের জন্য ধন্যবাদ', billed: 'ইনভয়েস', issued: 'তারিখ',
  },
};

/** Dates read dd/mm/yyyy everywhere. */
export const fmtDay = (v?: string | null) => (v ? dmy(v) : '');
export function nights(a?: string | null, b?: string | null) {
  if (!a || !b) return null;
  const n = Math.round((Date.parse(String(b).slice(0, 10)) - Date.parse(String(a).slice(0, 10))) / 86400000);
  return n > 0 ? n : null;
}

/** Same day in and out: a day-long trip. */
export const isDayTrip = (a?: string | null, b?: string | null) => !!a && !!b && String(a).slice(0, 10) === String(b).slice(0, 10);

const money = (n: number, c: string) => formatMoney(n, c, 'en') || '–';

/** Inline CSS for sheets and @page size. Rendered once per page. */
export function InvoiceStyles({ paper, screenScale = true }: { paper: Paper; screenScale?: boolean }) {
  const p = PAPERS.find((x) => x.v === paper) || PAPERS[0];
  const small = p.v === 'A5';
  return (
    <style>{`
      @page { size: ${p.v === 'Letter' ? 'letter' : p.v}; margin: 0; }
      .inv-sheet { width: ${p.w}mm; min-height: ${p.h}mm; padding: ${small ? 8 : 13}mm ${small ? 9 : 14}mm; box-sizing: border-box; background: #fff; color: #161a2e;
        font-size: ${small ? 8.2 : 10}pt; line-height: 1.45; position: relative; overflow: hidden; display: flex; flex-direction: column; font-family: "Hind Siliguri", system-ui, sans-serif; }
      .inv-sheet h1, .inv-sheet h2, .inv-sheet h3 { font-family: "Bricolage Grotesque Variable", "Hind Siliguri", sans-serif; }
      .inv-sheet table { width: 100%; border-collapse: collapse; }
      .inv-sheet .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .trip-prose { font-size: 0.95em; color: #393e55; }
      .trip-prose h1, .trip-prose h2, .trip-prose h3, .trip-prose h4 { font-size: 1.08em; font-weight: 700; color: #1d2142; margin: 3mm 0 1mm; }
      .trip-prose p { margin: 0 0 1.6mm; }
      .trip-prose ul, .trip-prose ol { margin: 0 0 2mm 5mm; padding: 0; } .trip-prose ul { list-style: disc; } .trip-prose ol { list-style: decimal; }
      .trip-prose table { margin: 1mm 0 3mm; font-size: 0.95em; } .trip-prose td, .trip-prose th { border: 0.25mm solid #cfd8d3; padding: 1.2mm 2mm; text-align: left; vertical-align: top; }
      .trip-prose th { background: #f1f2f8; } .trip-prose img, .trip-prose iframe, .trip-prose video { display: none; } .trip-prose a { color: #1d2142; }
      .inv-stamp { position: absolute; top: 44%; left: 50%; transform: translate(-50%, -50%) rotate(-22deg); font-size: ${small ? 46 : 72}pt; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; opacity: .06; pointer-events: none; white-space: nowrap; }
      ${screenScale ? `@media screen { .inv-sheet { box-shadow: 0 12px 40px -18px rgba(18,21,48,.45); margin: 0 auto 24px; } .inv-wrap { overflow-x: auto; padding: 4px; } }` : ''}
      @media print {
        html, body { background: #fff !important; }
        body * { visibility: hidden; }
        .print-area, .print-area * { visibility: visible; }
        .print-area { position: absolute; inset: 0 auto auto 0; width: ${p.w}mm; }
        .inv-sheet { box-shadow: none !important; margin: 0 !important; break-after: page; page-break-after: always; min-height: ${p.h}mm; height: ${p.h}mm; }
        .inv-sheet:last-child { break-after: auto; page-break-after: auto; }
        .inv-sheet.trip-sheet { height: auto; overflow: visible; display: block; }
        .no-print { display: none !important; }
        * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      }
    `}</style>
  );
}

function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <table><tbody>
      {rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (
        <tr key={k}><td style={{ padding: '1.2mm 0', color: '#60657a', width: '42%', verticalAlign: 'top' }}>{k}</td><td style={{ padding: '1.2mm 0', fontWeight: 600 }}>{v}</td></tr>
      ))}
    </tbody></table>
  );
}

export function Invoice({ data, template, copy, lang }: { data: InvoiceData; template: Template; copy: Copy; lang: InvLang }) {
  const t = L[lang];
  const { b, item, totals, business: biz } = data;
  const cur = b.currency || 'BDT';
  const n = nights(b.check_in, b.check_out);
  const isStay = ['resort', 'houseboat'].includes(b.item_type);
  const typeLabel = t.types[b.item_type] || t.types.custom;
  const accent = template === 'modern' ? '#ed1c24' : '#1d2142';
  const stamp = b.status === 'cancelled' ? t.st.cancelled : b.payment_status === 'paid' ? t.ps.paid : t.st[b.status];
  const guests = `${b.adults} ${t.adults}${b.children ? `, ${b.children} ${t.children}` : ''}`;
  const tripRows: [string, React.ReactNode][] = [
    [t.service, typeLabel],
    [t.package, b.item_title || b.destination || '–'],
    [t.location, item?.location || (b.item_title ? b.destination : null)],
    [t.duration, item?.duration],
    [isStay ? t.checkIn : t.travel, fmtDay(b.check_in) || t.toConfirm],
    [isStay ? t.checkOut : t.ret, fmtDay(b.check_out)],
    [t.nights, n ?? (isDayTrip(b.check_in, b.check_out) ? t.dayTrip : null)],
    [t.guests, guests],
    [t.rooms, b.rooms],
  ];
  const billRows: [string, React.ReactNode][] = [[t.phone, b.phone], [t.email, b.email], [t.address, b.address]];
  const verified = data.payments.filter((p) => p.status === 'verified' || p.status === 'refunded');

  const Logo = ({ light }: { light?: boolean }) =>
    biz.logo ? <img src={biz.logo} alt={biz.name} style={{ height: template === 'compact' ? '11mm' : '15mm', width: 'auto', objectFit: 'contain' }} />
      : <img src={light ? '/brand/logo-white.png' : '/brand/logo-dark.png'} alt={biz.name} style={{ height: template === 'compact' ? '11mm' : '15mm', width: 'auto' }} />;

  const CopyTag = () => (
    <span style={{ display: 'inline-block', border: `1.5px solid ${template === 'modern' ? '#fff' : accent}`, color: template === 'modern' ? '#fff' : accent, borderRadius: 4, padding: '0.6mm 2.5mm', fontSize: '7.5pt', fontWeight: 700, letterSpacing: '.12em' }}>
      {copy === 'office' ? t.officeCopy : t.customerCopy}
    </span>
  );

  const Meta = ({ light }: { light?: boolean }) => (
    <table style={{ width: 'auto', marginLeft: 'auto', color: light ? '#fff' : undefined }}><tbody>
      {([[t.no, <b key="n" style={{ fontFamily: 'ui-monospace, monospace', fontSize: '1.1em' }}>{b.invoice_no}</b>], [t.date, fmtDay(b.created_at)], [t.status, t.st[b.status]], [t.pay, t.ps[b.payment_status]]] as [string, React.ReactNode][]).map(([k, v]) => (
        <tr key={k}><td style={{ padding: '0.5mm 3mm 0.5mm 0', opacity: 0.75, textAlign: 'right' }}>{k}</td><td style={{ padding: '0.5mm 0', fontWeight: 600, textAlign: 'right', whiteSpace: 'nowrap' }}>{v}</td></tr>
      ))}
    </tbody></table>
  );

  const header = template === 'modern' ? (
    <div style={{ background: '#1d2142', color: '#fff', margin: '-13mm -14mm 6mm', padding: '9mm 14mm 7mm', display: 'flex', justifyContent: 'space-between', gap: '6mm', borderBottom: '2mm solid #ed1c24' }}>
      <div>
        <Logo light />
        <p style={{ marginTop: '2mm', opacity: 0.85, fontSize: '0.88em', maxWidth: '78mm' }}>{biz.address}<br />{biz.phone}{biz.email ? ` · ${biz.email}` : ''}{biz.website ? ` · ${biz.website}` : ''}</p>
      </div>
      <div style={{ textAlign: 'right' }}>
        <CopyTag />
        <h1 style={{ fontSize: '24pt', fontWeight: 800, letterSpacing: '.06em', margin: '2mm 0 1mm' }}>{t.invoice}</h1>
        <Meta light />
      </div>
    </div>
  ) : (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6mm', paddingBottom: template === 'compact' ? '3mm' : '5mm', borderBottom: `${template === 'compact' ? 0.6 : 1.4}mm solid ${accent}`, marginBottom: template === 'compact' ? '4mm' : '6mm' }}>
      <div>
        <Logo />
        <p style={{ marginTop: '2mm', color: '#60657a', fontSize: '0.88em', maxWidth: '80mm' }}><b style={{ color: '#161a2e' }}>{biz.name}</b><br />{biz.address}<br />{biz.phone}{biz.email ? ` · ${biz.email}` : ''}{biz.website ? <><br />{biz.website}</> : null}</p>
      </div>
      <div style={{ textAlign: 'right' }}>
        <CopyTag />
        <h1 style={{ fontSize: template === 'compact' ? '17pt' : '24pt', fontWeight: 800, color: accent, letterSpacing: '.06em', margin: '2mm 0 1mm' }}>{t.invoice}</h1>
        <Meta />
      </div>
    </div>
  );

  const box = (title: string, children: React.ReactNode) => (
    <div style={template === 'classic' ? { border: '0.3mm solid #cfd8d3', borderRadius: '1.5mm', padding: '3mm 4mm' } : template === 'modern' ? { background: '#f1f2f8', borderRadius: '2mm', padding: '3mm 4mm' } : { padding: '0 0 2mm' }}>
      <h3 style={{ fontSize: '0.78em', fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: accent, marginBottom: '1.5mm' }}>{title}</h3>
      {children}
    </div>
  );

  const thStyle: React.CSSProperties = template === 'modern'
    ? { background: '#1d2142', color: '#fff', padding: '2mm 2.5mm', fontWeight: 600, textAlign: 'left' }
    : { borderBottom: `0.5mm solid ${accent}`, padding: '2mm 2.5mm', fontWeight: 700, textAlign: 'left', color: accent };
  const td: React.CSSProperties = { padding: '2mm 2.5mm', borderBottom: '0.25mm solid #e3e8e5', verticalAlign: 'top' };

  if (template === 'signature') return <SignatureInvoice data={data} copy={copy} lang={lang} />;

  return (
    <article className="inv-sheet" data-template={template} data-copy={copy}>
      <div className="inv-stamp" style={{ color: b.status === 'cancelled' ? '#ed1c24' : '#1d2142' }}>{stamp}</div>
      {header}

      <div style={{ display: 'grid', gridTemplateColumns: template === 'compact' ? '1fr 1fr' : '0.9fr 1.1fr', gap: '5mm', marginBottom: '5mm' }}>
        {box(t.billTo, <><p style={{ fontSize: '1.15em', fontWeight: 700, marginBottom: '1mm' }}>{b.name}</p><Rows rows={billRows} /></>)}
        {box(t.trip, <Rows rows={tripRows} />)}
      </div>

      <table style={{ marginBottom: '3mm' }}>
        <thead><tr><th style={thStyle}>{t.item}</th><th style={{ ...thStyle, textAlign: 'right' }}>{t.qty}</th><th style={{ ...thStyle, textAlign: 'right' }}>{t.rate}</th><th style={{ ...thStyle, textAlign: 'right' }}>{t.amount}</th></tr></thead>
        <tbody>
          <ItemRowsFor data={data} lang={lang} td={td} accent={accent} />
        </tbody>
      </table>

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6mm', alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          {!Number(b.price_confirmed) && totals.total > 0 ? <p style={{ color: '#a50d12', fontSize: '0.88em', marginBottom: '2mm' }}>{t.estimate}</p> : null}
          {verified.length ? (
            <>
              <h3 style={{ fontSize: '0.78em', fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: accent, marginBottom: '1mm' }}>{t.payments}</h3>
              <table style={{ fontSize: '0.9em' }}><tbody>
                {verified.map((p) => (
                  <tr key={p.id}><td style={{ padding: '0.8mm 0' }}>{fmtDay(p.confirmed_at || p.created_at)}</td><td style={{ padding: '0.8mm 2mm', textTransform: 'capitalize' }}>{p.method}{p.trx_id ? ` · ${p.trx_id}` : ''}</td>
                    {copy === 'office' ? <td style={{ padding: '0.8mm 2mm', color: '#60657a' }}>{p.confirmed_name || ''}</td> : null}
                    <td className="num" style={{ padding: '0.8mm 0' }}>{p.status === 'refunded' ? '−' : ''}{money(Number(p.amount), cur)}</td></tr>
                ))}
              </tbody></table>
            </>
          ) : null}
        </div>
        <table style={{ width: template === 'compact' ? '58mm' : '72mm', flexShrink: 0 }}><tbody>
          {totals.lines.length > 1 || totals.discount ? <tr><td style={{ padding: '1mm 0', color: '#60657a' }}>{t.subtotal}</td><td className="num">{money(totals.subtotal, cur)}</td></tr> : null}
          {totals.discount ? <tr><td style={{ padding: '1mm 0', color: '#60657a' }}>{t.discount}</td><td className="num">−{money(totals.discount, cur)}</td></tr> : null}
          <tr><td style={{ padding: '1.5mm 0', fontWeight: 700, borderTop: '0.3mm solid #cfd8d3' }}>{t.total}</td><td className="num" style={{ fontWeight: 700, borderTop: '0.3mm solid #cfd8d3' }}>{totals.total ? money(totals.total, cur) : t.toConfirm}</td></tr>
          <tr><td style={{ padding: '1mm 0', color: '#60657a' }}>{t.paid}</td><td className="num">{money(totals.paid, cur)}</td></tr>
          <tr><td style={{ padding: '2mm 2mm', fontWeight: 800, background: template === 'compact' ? 'transparent' : accent, color: template === 'compact' ? accent : '#fff', fontSize: '1.08em' }}>{t.due}</td>
            <td className="num" style={{ padding: '2mm 2mm', fontWeight: 800, background: template === 'compact' ? 'transparent' : accent, color: template === 'compact' ? accent : '#fff', fontSize: '1.08em' }}>{money(totals.due, cur)}</td></tr>
        </tbody></table>
      </div>

      {copy === 'customer' && data.methods?.length && totals.due > 0 && b.status !== 'cancelled' ? (
        <div style={{ marginTop: '4mm', fontSize: '0.88em' }}>
          {box(t.howToPay, (
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(3, data.methods.length)}, 1fr)`, gap: '3mm' }}>
              {data.methods.map((m) => (
                <div key={m.title}><b>{m.title}</b>{m.details.map(([k, v]) => <div key={k} style={{ color: '#3d4a44' }}>{k}: {v}</div>)}</div>
              ))}
              <div style={{ gridColumn: '1 / -1', color: '#60657a' }}>{t.ref} <b>{b.invoice_no}</b></div>
            </div>
          ))}
        </div>
      ) : null}

      {copy === 'office' ? (
        <div style={{ marginTop: '4mm', border: '0.3mm dashed #9aa8a1', borderRadius: '1.5mm', padding: '3mm 4mm', fontSize: '0.9em' }}>
          <h3 style={{ fontSize: '0.78em', fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: '#60657a', marginBottom: '1mm' }}>{t.office}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '3mm' }}>
            <div><span style={{ color: '#60657a' }}>{t.received}</span><br /><b>{data.staff?.received || '—'}</b></div>
            <div><span style={{ color: '#60657a' }}>{t.handled}</span><br /><b>{data.staff?.assigned || '—'}</b></div>
            <div><span style={{ color: '#60657a' }}>{t.confirmedBy}</span><br /><b>{data.staff?.confirmed || '—'}</b>{b.confirmed_at ? <span style={{ color: '#60657a' }}> · {fmtDay(b.confirmed_at)}</span> : null}</div>
          </div>
          {b.internal_note ? <p style={{ marginTop: '2mm' }}><span style={{ color: '#60657a' }}>{t.note}:</span> {b.internal_note}</p> : null}
        </div>
      ) : null}

      <div style={{ marginTop: 'auto', paddingTop: '5mm' }}>
        {data.terms ? <div style={{ fontSize: '0.82em', color: '#4a5752', marginBottom: '7mm' }}><b style={{ color: accent }}>{t.terms}: </b>{data.terms}</div> : null}
        {template !== 'compact' ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '20mm', marginBottom: '5mm' }}>
            {[t.sigCustomer, data.signature].map((s) => <div key={s} style={{ flex: 1, borderTop: '0.3mm solid #6b7a73', paddingTop: '1.5mm', textAlign: 'center', color: '#60657a', fontSize: '0.85em' }}>{s}</div>)}
          </div>
        ) : null}
        <p style={{ textAlign: 'center', fontSize: '0.82em', color: '#60657a', borderTop: template === 'compact' ? '0.3mm solid #e3e8e5' : undefined, paddingTop: '2mm' }}>
          {data.footer} {biz.website ? `· ${biz.website}` : ''}
        </p>
      </div>
    </article>
  );
}

/** Item rows, grouped (Rooms, Services, Food…) when a booking has more than one kind of line. */
function ItemRowsFor({ data, lang, td, accent }: { data: InvoiceData; lang: InvLang; td: React.CSSProperties; accent: string }) {
  const t = L[lang];
  const { b, totals } = data;
  const cur = b.currency || 'BDT';
  const typeLabel = t.types[b.item_type] || t.types.custom;
  const groups = Array.from(new Set(totals.lines.map((l) => l.group || 'package')));
  const grouped = groups.length > 1 || groups[0] === 'rooms';
  const many = totals.lines.length > 12;
  const cell: React.CSSProperties = many ? { ...td, paddingTop: '1.1mm', paddingBottom: '1.1mm', fontSize: '0.92em' } : td;
  if (!totals.lines.length) return <tr><td style={td} colSpan={4}>{b.item_title || b.destination || typeLabel} · <i>{t.toConfirm}</i></td></tr>;
  const sub = (l: InvoiceLine) => (l.group === 'rooms' && l.note ? t.roomNote(l.note) : l.note ? `${t.per} ${l.note}` : null);
  return (
    <>
      {groups.map((g) => {
        const ls = totals.lines.filter((l) => (l.group || 'package') === g);
        const gsum = ls.reduce((s2, l) => s2 + l.amount, 0);
        return (
          <React.Fragment key={g}>
            {grouped ? (
              <tr>
                <td colSpan={3} style={{ padding: '2.2mm 2.5mm 1mm', fontSize: '0.78em', fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: accent }}>
                  {t.groups[g] || g}{g === 'rooms' ? <span style={{ fontWeight: 600, color: '#60657a', letterSpacing: 0, textTransform: 'none' }}> · {b.item_title}{b.check_in ? ` · ${fmtDay(b.check_in)}` : ''}{b.check_out ? ` – ${fmtDay(b.check_out)}` : ''}</span> : null}
                </td>
                <td className="num" style={{ padding: '2.2mm 2.5mm 1mm', fontSize: '0.8em', color: '#60657a' }}>{ls.length > 1 ? money(gsum, cur) : ''}</td>
              </tr>
            ) : null}
            {ls.map((l, i) => (
              <tr key={i}>
                <td style={{ ...cell, paddingLeft: grouped ? '5mm' : cell.paddingLeft }}>{l.label}
                  {sub(l) ? <span style={{ display: 'block', color: '#60657a', fontSize: '0.86em' }}>{sub(l)}</span> : null}
                  {!grouped && l.group === 'package' && b.item_type !== 'custom' ? <span style={{ display: 'block', color: '#60657a', fontSize: '0.88em' }}>{typeLabel}{b.check_in ? ` · ${fmtDay(b.check_in)}` : ''}{b.check_out ? ` – ${fmtDay(b.check_out)}` : ''}</span> : null}
                </td>
                <td style={cell} className="num">{l.qty}</td><td style={cell} className="num">{money(l.unit, cur)}</td><td style={cell} className="num">{money(l.amount, cur)}</td>
              </tr>
            ))}
          </React.Fragment>
        );
      })}
    </>
  );
}

/**
 * The main invoice: a dark green band down the left with the logo, company details, invoice number and the amount due;
 * the bill on the right. Prints on one A4 page with up to about 25 lines.
 */
function SignatureInvoice({ data, copy, lang }: { data: InvoiceData; copy: Copy; lang: InvLang }) {
  const t = L[lang];
  const { b, item, totals, business: biz } = data;
  const cur = b.currency || 'BDT';
  const n = nights(b.check_in, b.check_out);
  const isStay = ['resort', 'houseboat'].includes(b.item_type);
  const typeLabel = t.types[b.item_type] || t.types.custom;
  const green = '#1d2142', red = '#ed1c24', gold = '#e8b04a', muted = '#60657a';
  const stamp = b.status === 'cancelled' ? t.st.cancelled : b.payment_status === 'paid' ? t.ps.paid : t.st[b.status];
  const verified = data.payments.filter((p) => p.status === 'verified' || p.status === 'refunded');
  const label: React.CSSProperties = { fontSize: '0.72em', fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase' };
  const side: React.CSSProperties = { ...label, color: 'rgba(255,255,255,.55)', marginBottom: '0.8mm' };
  const td: React.CSSProperties = { padding: '1.8mm 2.5mm', borderBottom: '0.25mm solid #e6ebe8', verticalAlign: 'top' };
  const th: React.CSSProperties = { ...label, padding: '2mm 2.5mm', textAlign: 'left', color: green, borderBottom: `0.6mm solid ${green}` };
  const facts: [string, React.ReactNode][] = ([
    [t.service, typeLabel], [t.package, b.item_title || b.destination || '–'], [t.location, item?.location || (b.item_title ? b.destination : null)],
    [t.duration, item?.duration], [isStay ? t.checkIn : t.travel, fmtDay(b.check_in) || t.toConfirm], [isStay ? t.checkOut : t.ret, fmtDay(b.check_out)],
    [t.nights, n ?? (isDayTrip(b.check_in, b.check_out) ? t.dayTrip : null)], [t.guests, `${b.adults} ${t.adults}${b.children ? `, ${b.children} ${t.children}` : ''}`], [t.rooms, b.rooms],
  ] as [string, React.ReactNode][]).filter(([, v]) => v !== null && v !== undefined && v !== '');
  return (
    <article className="inv-sheet" data-template="signature" data-copy={copy} style={{ padding: 0, display: 'grid', gridTemplateColumns: '56mm 1fr' }}>
      <div className="inv-stamp" style={{ color: b.status === 'cancelled' ? red : green, left: '60%' }}>{stamp}</div>
      {/* Side band */}
      <aside style={{ background: `linear-gradient(180deg, ${green} 0%, #272c57 55%, #121530 100%)`, color: '#fff', padding: '12mm 7mm 10mm', display: 'flex', flexDirection: 'column', position: 'relative' }}>
        <div style={{ position: 'absolute', top: 0, right: 0, width: '1.6mm', height: '100%', background: `linear-gradient(180deg, ${red}, ${gold})` }} />
        {biz.logo ? <img src={biz.logo} alt={biz.name} style={{ width: '40mm', height: 'auto', maxHeight: '22mm', objectFit: 'contain', filter: 'brightness(0) invert(1)' }} />
          : <img src="/brand/logo-white.png" alt={biz.name} style={{ width: '40mm', height: 'auto' }} />}
        <p style={{ marginTop: '4mm', fontWeight: 700, fontSize: '1.05em' }}>{biz.name}</p>
        <p style={{ marginTop: '1mm', fontSize: '0.84em', lineHeight: 1.5, color: 'rgba(255,255,255,.78)' }}>
          {biz.address}{biz.address ? <br /> : null}{biz.phone}{biz.email ? <><br />{biz.email}</> : null}{biz.website ? <><br />{biz.website}</> : null}
        </p>
        <div style={{ marginTop: '9mm' }}>
          <p style={side}>{t.no}</p>
          <p style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 700, fontSize: '1.12em' }}>{b.invoice_no}</p>
          <p style={{ ...side, marginTop: '4mm' }}>{t.issued}</p>
          <p style={{ fontWeight: 600 }}>{fmtDay(b.created_at)}</p>
          <p style={{ ...side, marginTop: '4mm' }}>{t.status}</p>
          <p style={{ fontWeight: 600 }}>{t.st[b.status]} · {t.ps[b.payment_status]}</p>
        </div>
        <div style={{ marginTop: '9mm' }}>
          <p style={side}>{t.billTo}</p>
          <p style={{ fontWeight: 700, fontSize: '1.08em' }}>{b.name}</p>
          <p style={{ fontSize: '0.86em', color: 'rgba(255,255,255,.8)', lineHeight: 1.5 }}>{b.phone}{b.email ? <><br />{b.email}</> : null}{b.address ? <><br />{b.address}</> : null}</p>
        </div>
        <div style={{ marginTop: 'auto', paddingTop: '8mm' }}>
          <p style={side}>{t.due}</p>
          <p style={{ fontSize: '19pt', fontWeight: 800, color: totals.due > 0 ? gold : '#9fe0b9', lineHeight: 1.1 }}>{money(totals.due, cur)}</p>
          <p style={{ marginTop: '1.5mm', fontSize: '0.8em', color: 'rgba(255,255,255,.6)' }}>{t.total} {totals.total ? money(totals.total, cur) : t.toConfirm} · {t.paid} {money(totals.paid, cur)}</p>
        </div>
      </aside>

      {/* Bill */}
      <div style={{ padding: '12mm 12mm 9mm 10mm', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '4mm' }}>
          <div>
            <h1 style={{ fontSize: '26pt', fontWeight: 800, letterSpacing: '.08em', color: green, lineHeight: 1 }}>{t.invoice}</h1>
            <p style={{ marginTop: '1.5mm', color: muted }}>{t.billed} {b.item_title || b.destination || typeLabel}</p>
          </div>
          <span style={{ display: 'inline-block', background: copy === 'office' ? '#161a2e' : red, color: '#fff', borderRadius: '1.2mm', padding: '1mm 3mm', fontSize: '7.5pt', fontWeight: 800, letterSpacing: '.14em', whiteSpace: 'nowrap' }}>
            {copy === 'office' ? t.officeCopy : t.customerCopy}
          </span>
        </div>

        <div style={{ marginTop: '6mm', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '2.5mm 4mm', background: '#f4f8f6', borderRadius: '2.5mm', padding: '3.5mm 4mm' }}>
          {facts.map(([k, v]) => (
            <div key={k} style={{ minWidth: 0 }}><p style={{ ...label, fontSize: '0.66em', color: muted }}>{k}</p><p style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{v}</p></div>
          ))}
        </div>

        <table style={{ marginTop: '6mm' }}>
          <thead><tr><th style={th}>{t.item}</th><th style={{ ...th, textAlign: 'right' }}>{t.qty}</th><th style={{ ...th, textAlign: 'right' }}>{t.rate}</th><th style={{ ...th, textAlign: 'right' }}>{t.amount}</th></tr></thead>
          <tbody><ItemRowsFor data={data} lang={lang} td={td} accent={green} /></tbody>
        </table>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6mm', alignItems: 'flex-start', marginTop: '3mm' }}>
          <div style={{ flex: 1, minWidth: 0, fontSize: '0.9em' }}>
            {!Number(b.price_confirmed) && totals.total > 0 ? <p style={{ color: '#a50d12', marginBottom: '2mm' }}>{t.estimate}</p> : null}
            {verified.length ? (
              <>
                <p style={{ ...label, color: green, marginBottom: '1mm' }}>{t.payments}</p>
                <table><tbody>
                  {verified.map((p) => (
                    <tr key={p.id}><td style={{ padding: '0.7mm 0' }}>{fmtDay(p.confirmed_at || p.created_at)}</td><td style={{ padding: '0.7mm 2mm', textTransform: 'capitalize' }}>{p.method}{p.trx_id ? ` · ${p.trx_id}` : ''}</td>
                      {copy === 'office' ? <td style={{ padding: '0.7mm 2mm', color: muted }}>{p.confirmed_name || ''}</td> : null}
                      <td className="num" style={{ padding: '0.7mm 0' }}>{p.status === 'refunded' ? '−' : ''}{money(Number(p.amount), cur)}</td></tr>
                  ))}
                </tbody></table>
              </>
            ) : null}
          </div>
          <table style={{ width: '66mm', flexShrink: 0 }}><tbody>
            {totals.lines.length > 1 || totals.discount ? <tr><td style={{ padding: '1mm 0', color: muted }}>{t.subtotal}</td><td className="num">{money(totals.subtotal, cur)}</td></tr> : null}
            {totals.discount ? <tr><td style={{ padding: '1mm 0', color: muted }}>{t.discount}</td><td className="num">−{money(totals.discount, cur)}</td></tr> : null}
            <tr><td style={{ padding: '1.5mm 0', fontWeight: 700, borderTop: '0.3mm solid #cfd8d3' }}>{t.total}</td><td className="num" style={{ fontWeight: 700, borderTop: '0.3mm solid #cfd8d3' }}>{totals.total ? money(totals.total, cur) : t.toConfirm}</td></tr>
            <tr><td style={{ padding: '1mm 0', color: muted }}>{t.paid}</td><td className="num">{money(totals.paid, cur)}</td></tr>
            <tr><td style={{ padding: '2.2mm 2.5mm', fontWeight: 800, background: green, color: '#fff', borderRadius: '1.5mm 0 0 1.5mm' }}>{t.due}</td>
              <td className="num" style={{ padding: '2.2mm 2.5mm', fontWeight: 800, background: green, color: '#fff', fontSize: '1.1em', borderRadius: '0 1.5mm 1.5mm 0' }}>{money(totals.due, cur)}</td></tr>
          </tbody></table>
        </div>

        {copy === 'customer' && data.methods?.length && totals.due > 0 && b.status !== 'cancelled' ? (
          <div style={{ marginTop: '5mm', fontSize: '0.86em', borderLeft: `1mm solid ${gold}`, background: '#fdf8ee', borderRadius: '0 2mm 2mm 0', padding: '3mm 4mm' }}>
            <p style={{ ...label, color: '#8a5a0b', marginBottom: '1.5mm' }}>{t.howToPay}</p>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(3, data.methods.length)}, 1fr)`, gap: '3mm' }}>
              {data.methods.map((m) => <div key={m.title}><b>{m.title}</b>{m.details.map(([k, v]) => <div key={k} style={{ color: '#3d4a44' }}>{k}: {v}</div>)}</div>)}
            </div>
            <p style={{ marginTop: '1.5mm', color: muted }}>{t.ref} <b>{b.invoice_no}</b></p>
          </div>
        ) : null}

        {copy === 'office' ? (
          <div style={{ marginTop: '5mm', border: '0.3mm dashed #9aa8a1', borderRadius: '2mm', padding: '3mm 4mm', fontSize: '0.88em' }}>
            <p style={{ ...label, color: muted, marginBottom: '1mm' }}>{t.office}</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '3mm' }}>
              <div><span style={{ color: muted }}>{t.received}</span><br /><b>{data.staff?.received || '—'}</b></div>
              <div><span style={{ color: muted }}>{t.handled}</span><br /><b>{data.staff?.assigned || '—'}</b></div>
              <div><span style={{ color: muted }}>{t.confirmedBy}</span><br /><b>{data.staff?.confirmed || '—'}</b>{b.confirmed_at ? <span style={{ color: muted }}> · {fmtDay(b.confirmed_at)}</span> : null}</div>
            </div>
            {b.internal_note ? <p style={{ marginTop: '2mm' }}><span style={{ color: muted }}>{t.note}:</span> {b.internal_note}</p> : null}
          </div>
        ) : null}

        <div style={{ marginTop: 'auto', paddingTop: '6mm' }}>
          {data.terms ? <p style={{ fontSize: '0.8em', color: '#4a5752', marginBottom: '8mm' }}><b style={{ color: green }}>{t.terms}: </b>{data.terms}</p> : null}
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '16mm', marginBottom: '5mm' }}>
            {[t.sigCustomer, data.signature].map((x) => <div key={x} style={{ flex: 1, borderTop: '0.3mm solid #6b7a73', paddingTop: '1.5mm', textAlign: 'center', color: muted, fontSize: '0.82em' }}>{x}</div>)}
          </div>
          <p style={{ textAlign: 'center', fontSize: '0.8em', color: muted }}>{data.footer && data.footer.toLowerCase().includes(t.thanks.toLowerCase().slice(0, 12)) ? <b style={{ color: green }}>{data.footer}</b> : <><b style={{ color: green }}>{t.thanks}</b>{data.footer ? ` · ${data.footer}` : ''}</>}</p>
        </div>
      </div>
    </article>
  );
}

export type TripInfo = {
  plan: string; summary: string; highlights: string[]; itinerary: { title: string; body: string }[];
  inclusions: string[]; exclusions: string[]; requirements: string; about: string; url: string;
};

const TL = {
  en: { title: 'Full trip details', plan: 'Your trip plan', highlights: 'Highlights', days: 'Day-by-day plan', day: 'Day', inc: 'Included', exc: 'Not included',
    req: 'Documents needed', about: 'About this package', more: 'Full package page', help: 'Questions during the trip? Call', guest: 'Guest', ref: 'Invoice' },
  bn: { title: 'ট্রিপের পূর্ণ বিবরণ', plan: 'আপনার ট্রিপ প্ল্যান', highlights: 'হাইলাইটস', days: 'দিনভিত্তিক পরিকল্পনা', day: 'দিন', inc: 'যা অন্তর্ভুক্ত', exc: 'যা অন্তর্ভুক্ত নয়',
    req: 'প্রয়োজনীয় কাগজপত্র', about: 'প্যাকেজ সম্পর্কে', more: 'প্যাকেজের পূর্ণ পেজ', help: 'ট্রিপের সময় কোনো প্রশ্ন? কল করুন', guest: 'অতিথি', ref: 'ইনভয়েস' },
};

export function hasTripInfo(t: TripInfo | null | undefined) {
  return !!t && !!(t.plan || t.summary || t.highlights.length || t.itinerary.length || t.inclusions.length || t.exclusions.length || t.requirements || t.about);
}

/** Extra sheet after the invoice: the trip plan the office wrote plus the package details. Grows past one page when needed. */
export function TripSheet({ data, trip, lang }: { data: InvoiceData; trip: TripInfo; lang: InvLang }) {
  if (!hasTripInfo(trip)) return null;
  const t = TL[lang];
  const L0 = L[lang];
  const { b, item, business: biz } = data;
  const isStay = ['resort', 'houseboat'].includes(b.item_type);
  const dates = [...new Set([fmtDay(b.check_in), fmtDay(b.check_out)])].filter(Boolean).join(' – ');
  const h3: React.CSSProperties = { fontSize: '0.78em', fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: '#1d2142', margin: '0 0 1.5mm' };
  const section: React.CSSProperties = { marginBottom: '5mm', breakInside: 'avoid' };
  const list = (items: string[], mark: string, color: string) => (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{items.map((x, i) => <li key={i} style={{ display: 'flex', gap: '2mm', padding: '0.5mm 0' }}><span style={{ color, fontWeight: 700 }}>{mark}</span><span>{x}</span></li>)}</ul>
  );
  return (
    <article className="inv-sheet trip-sheet" data-testid="trip-sheet">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6mm', paddingBottom: '4mm', borderBottom: '1.2mm solid #1d2142', marginBottom: '5mm' }}>
        <div>
          {biz.logo ? <img src={biz.logo} alt={biz.name} style={{ height: '12mm', width: 'auto', objectFit: 'contain' }} /> : <img src="/brand/logo-dark.png" alt={biz.name} style={{ height: '12mm', width: 'auto' }} />}
          <p style={{ marginTop: '1.5mm', color: '#60657a', fontSize: '0.85em' }}>{biz.phone}{biz.website ? ` · ${biz.website}` : ''}</p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <h1 style={{ fontSize: '19pt', fontWeight: 800, color: '#1d2142', margin: 0 }}>{t.title}</h1>
          <p style={{ color: '#60657a', marginTop: '1mm' }}>{t.ref} <b style={{ fontFamily: 'ui-monospace, monospace', color: '#161a2e' }}>{b.invoice_no}</b></p>
        </div>
      </div>

      <div style={{ background: '#f1f2f8', borderRadius: '2mm', padding: '3.5mm 4mm', marginBottom: '5mm', display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '4mm' }}>
        <div>
          <p style={{ fontSize: '1.25em', fontWeight: 800, color: '#1d2142' }}>{b.item_title || b.destination || L0.types[b.item_type] || ''}</p>
          <p style={{ color: '#3d4a44' }}>{[item?.location, item?.duration].filter(Boolean).join(' · ')}</p>
          {trip.summary ? <p style={{ marginTop: '1.5mm', color: '#3d4a44' }}>{trip.summary}</p> : null}
        </div>
        <Rows rows={[[t.guest, `${b.name} · ${b.phone}`], [isStay ? `${L0.checkIn} – ${L0.checkOut}` : `${L0.travel}`, dates || L0.toConfirm], [L0.guests, `${b.adults} ${L0.adults}${b.children ? `, ${b.children} ${L0.children}` : ''}`], [L0.rooms, b.rooms]]} />
      </div>

      {trip.plan ? (
        <div style={{ ...section, border: '0.5mm solid #ed1c24', borderRadius: '2mm', padding: '3.5mm 4mm' }}>
          <h3 style={{ ...h3, color: '#a50d12' }}>{t.plan}</h3>
          <p style={{ whiteSpace: 'pre-line', fontWeight: 600 }}>{trip.plan}</p>
        </div>
      ) : null}

      {trip.highlights.length ? <div style={section}><h3 style={h3}>{t.highlights}</h3>{list(trip.highlights, '★', '#c48a12')}</div> : null}

      {trip.itinerary.length ? (
        <div style={section}>
          <h3 style={h3}>{t.days}</h3>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {trip.itinerary.map((d, i) => (
              <li key={i} style={{ display: 'flex', gap: '3mm', padding: '1.5mm 0', borderBottom: '0.25mm solid #e3e8e5', breakInside: 'avoid' }}>
                <span style={{ flexShrink: 0, width: '14mm', fontWeight: 800, color: '#1d2142' }}>{t.day} {lang === 'bn' ? (i + 1).toLocaleString('bn-BD') : i + 1}</span>
                <span><b>{d.title}</b>{d.body ? <span style={{ display: 'block', whiteSpace: 'pre-line', color: '#3d4a44' }}>{d.body}</span> : null}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {trip.inclusions.length || trip.exclusions.length ? (
        <div style={{ ...section, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6mm' }}>
          <div>{trip.inclusions.length ? <><h3 style={h3}>{t.inc}</h3>{list(trip.inclusions, '✓', '#167a4a')}</> : null}</div>
          <div>{trip.exclusions.length ? <><h3 style={h3}>{t.exc}</h3>{list(trip.exclusions, '✕', '#a50d12')}</> : null}</div>
        </div>
      ) : null}

      {trip.requirements ? <div style={section}><h3 style={h3}>{t.req}</h3><div className="trip-prose" dangerouslySetInnerHTML={{ __html: trip.requirements }} /></div> : null}
      {trip.about ? <div style={{ marginBottom: '5mm' }}><h3 style={h3}>{t.about}</h3><div className="trip-prose" dangerouslySetInnerHTML={{ __html: trip.about }} /></div> : null}

      <p style={{ marginTop: '4mm', paddingTop: '2mm', borderTop: '0.3mm solid #e3e8e5', textAlign: 'center', fontSize: '0.85em', color: '#60657a' }}>
        {t.help} <b style={{ color: '#161a2e' }}>{biz.phone}</b>{trip.url ? <> · {t.more}: <span style={{ color: '#1d2142' }}>{trip.url.replace(/^https?:\/\//, '')}</span></> : null}
      </p>
    </article>
  );
}
