import 'server-only';
import { queryOne } from '../db';
import { getSettings } from '../repos/content';
import { siteUrl } from '../seo';
import { lines, lp, parseJson, pick } from '../i18n';
import { notInHtml } from '@/components/site/PackageView';
import { bookingItem, bookingPayments, bookingRoomLines, invoiceTotals, type Booking } from './bookings';
import { publicMethods } from './payments';
import { PAPERS, TEMPLATES, type InvoiceData, type InvLang, type TripInfo, type Paper, type Template } from '@/components/invoice/Invoice';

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
  const [item, payments, methods, staff, rooms] = await Promise.all([
    bookingItem(b, lang),
    bookingPayments(b.id, !opts.office),
    inv.show_payment_methods === false ? Promise.resolve([]) : publicMethods(lang),
    opts.office
      ? queryOne<{ received: string | null; assigned: string | null; confirmed: string | null }>(
        `SELECT (SELECT name FROM users WHERE id = ?) AS received, (SELECT name FROM users WHERE id = ?) AS assigned, (SELECT name FROM users WHERE id = ?) AS confirmed`,
        [b.received_by ?? 0, b.assigned_to ?? 0, b.confirmed_by ?? 0])
      : Promise.resolve(null),
    bookingRoomLines(b, lang),
  ]);
  const site = siteUrl(s.seo).replace(/^https?:\/\//, '');
  return {
    b, item, payments, totals: invoiceTotals(b, rooms),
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

export type TripDetails = TripInfo;

/**
 * Everything the guest needs for the trip itself: the office's own trip plan for this booking
 * (pickup, times, hotel/ship, guide contact) plus the package's highlights, day plan,
 * inclusions, exclusions and description. Content HTML is sanitized when it is saved.
 */
export async function loadTripDetails(b: Booking, lang: InvLang): Promise<TripDetails> {
  const out: TripDetails = { plan: String((b as Booking & { trip_plan?: string | null }).trip_plan || '').trim(), summary: '', highlights: [], itinerary: [], inclusions: [], exclusions: [], requirements: '', about: '', url: '' };
  const t = b.item_type;
  const sql: Record<string, string> = {
    tour: 'SELECT slug, summary_bn, summary_en, highlights_bn, highlights_en, inclusions_bn, inclusions_en, exclusions_bn, exclusions_en, itinerary, content_bn, content_en FROM tours',
    event: 'SELECT slug, summary_bn, summary_en, content_bn, content_en FROM events',
    resort: 'SELECT slug, summary_bn, summary_en, description_bn AS content_bn, description_en AS content_en FROM properties',
    houseboat: 'SELECT slug, summary_bn, summary_en, description_bn AS content_bn, description_en AS content_en FROM properties',
    visa: 'SELECT slug, summary_bn, summary_en, requirements_bn, requirements_en, content_bn, content_en FROM visas',
  };
  if (!t || !sql[t] || (!b.item_id && !b.item_slug)) return out;
  const row = await queryOne<Record<string, any>>(`${sql[t]} WHERE ${b.item_id ? 'id' : 'slug'} = ? LIMIT 1`, [b.item_id || b.item_slug]).catch(() => null);
  if (!row) return out;
  const loc = lang as 'bn' | 'en';
  out.summary = pick(row, 'summary', loc);
  out.highlights = lines(pick(row, 'highlights', loc));
  out.requirements = pick(row, 'requirements', loc);
  out.about = pick(row, 'content', loc);
  // Same rule as the package page: skip list items the description already shows.
  out.inclusions = notInHtml(lines(pick(row, 'inclusions', loc)), out.about);
  out.exclusions = notInHtml(lines(pick(row, 'exclusions', loc)), out.about);
  out.itinerary = parseJson<Record<string, string>[]>(row.itinerary, [])
    .map((d) => ({ title: pick(d, 'title', loc), body: pick(d, 'body', loc) }))
    .filter((d) => d.title || d.body);
  const paths: Record<string, string> = { tour: 'tours', event: 'events', resort: 'resorts', houseboat: 'houseboats', visa: 'visa' };
  const s = await getSettings();
  out.url = `${siteUrl(s.seo)}${lp(loc, `/${paths[t]}/${row.slug}`)}`;
  return out;
}
