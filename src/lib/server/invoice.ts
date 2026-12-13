import 'server-only';
import { queryOne } from '../db';
import { getSettings } from '../repos/content';
import { siteUrl } from '../seo';
import { bookingItem, bookingPayments, invoiceTotals, type Booking } from './bookings';
import { publicMethods } from './payments';
import { PAPERS, TEMPLATES, type InvoiceData, type InvLang, type Paper, type Template } from '@/components/invoice/Invoice';

export type InvoiceDefaults = { template: Template; paper: Paper; copies: 'both' | 'customer' | 'office' };

export async function invoiceDefaults(): Promise<InvoiceDefaults> {
  const inv = (await getSettings()).invoice || {};
  return {
    template: (TEMPLATES.some((x) => x.v === inv.template) ? inv.template : 'classic') as Template,
    paper: (PAPERS.some((x) => x.v === inv.paper) ? inv.paper : 'A4') as Paper,
    copies: (['both', 'customer', 'office'].includes(inv.copies) ? inv.copies : 'both') as InvoiceDefaults['copies'],
  };
}

export async function loadInvoiceData(b: Booking, lang: InvLang, opts: { office?: boolean } = {}): Promise<InvoiceData> {
  const s = await getSettings();
  const biz = s.business || {};
  const inv = s.invoice || {};
  const [item, payments, methods, staff] = await Promise.all([
    bookingItem(b, lang),
    bookingPayments(b.id, !opts.office),
    inv.show_payment_methods === false ? Promise.resolve([]) : publicMethods(lang),
    opts.office
      ? queryOne<{ received: string | null; assigned: string | null; confirmed: string | null }>(
        `SELECT (SELECT name FROM users WHERE id = ?) AS received, (SELECT name FROM users WHERE id = ?) AS assigned, (SELECT name FROM users WHERE id = ?) AS confirmed`,
        [b.received_by ?? 0, b.assigned_to ?? 0, b.confirmed_by ?? 0])
      : Promise.resolve(null),
  ]);
  const site = siteUrl(s.seo).replace(/^https?:\/\//, '');
  return {
    b, item, payments, totals: invoiceTotals(b),
    business: {
      name: (lang === 'en' ? biz.name_en : biz.name_bn) || biz.name_en || 'VromonChokro',
      address: (lang === 'en' ? biz.address_en : biz.address_bn) || biz.address_en || '',
      phone: [biz.phone_primary, biz.phone_alt].filter(Boolean).join(', '), email: biz.email || '', website: site, logo: inv.logo || '',
    },
    terms: (lang === 'en' ? inv.terms_en : inv.terms_bn) || inv.terms_en || '',
    footer: (lang === 'en' ? inv.footer_en : inv.footer_bn) || inv.footer_en || '',
    signature: inv.signature_label || (lang === 'en' ? 'Authorised signature' : 'অনুমোদিত স্বাক্ষর'),
    staff: staff ?? undefined,
    methods: methods.filter((m) => m.kind === 'manual' && m.details.length).map((m) => ({ title: m.title, details: m.details })),
  };
}
