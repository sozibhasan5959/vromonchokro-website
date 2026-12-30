import 'server-only';
import crypto from 'node:crypto';
import { execute, query, queryOne } from '../db';
import { siteUrl } from '@/lib/seo';
import { getSettings } from '@/lib/repos/content';
import { lines, lp, parseJson, type Locale } from '@/lib/i18n';
import { dhakaToday, dmy } from '@/lib/dates';
import {
  addDays, AIR, daysFromStops, DEFAULT_TERMS, emptyPlan, GROUPS, ITEM_GROUPS, labelOf, MEALS, nightsOf, planTotals, questionsIn, REGIONS, SOURCES, STAY, TRANSPORT, UNITS, WISHES,
  type ItemGroup, type PlanData, type PlanItem, type Stop, type Unit,
} from '../dream';
import { can, staffWho } from './auth';
import { notifyPerson } from './booking-alerts';
import { paySettings } from './booking-pay';
import { publicMethods } from './payments';
import { newReference } from './public-forms';
import { cleanText } from './sanitize';
import { notifySettings, sendTelegram, tgEscape as esc } from './telegram';
import type { DreamInput } from '../validation';

// ---------------------------------------------------------------- requests

type Raw = Record<string, any>;
export type DreamRequest = {
  id: number; reference: string; source: string; status: string; locale: 'bn' | 'en'; name: string; phone: string; email: string | null;
  region: 'domestic' | 'international' | null; air_ticket: string | null; couples: number | null; group_type: string | null; adults: number; children: number; boarding: string | null; stops: Stop[]; start_date: string | null; flexible: boolean;
  transport: string[]; stay_class: string | null; rooms: number | null; stay_wish: string | null; meals: string | null; wishes: string[];
  budget: number | null; budget_per: 'person' | 'total'; message: string | null; assigned_to: number | null; created_by: number | null; booking_id: number | null; created_at: string;
};
const toRequest = (r: Raw): DreamRequest => ({
  ...(r as DreamRequest), stops: parseJson<Stop[]>(r.stops, []), transport: parseJson<string[]>(r.transport, []), wishes: parseJson<string[]>(r.wishes, []),
  flexible: !!Number(r.flexible), budget: r.budget === null ? null : Number(r.budget), start_date: r.start_date ? String(r.start_date).slice(0, 10) : null,
});
export async function getRequest(id: number) {
  const r = await queryOne<Raw>('SELECT * FROM tour_requests WHERE id = ?', [id]);
  return r ? toRequest(r) : null;
}
export const addRequestNote = (id: number, userId: number | null, note: string) => execute('INSERT INTO tour_request_notes (request_id, user_id, note) VALUES (?, ?, ?)', [id, userId, note.slice(0, 5000)]);

/** Couples are counted in pairs, and someone travelling solo is one person, whatever the form sent. */
function people(d: DreamInput) {
  if (d.group_type === 'solo') return { couples: null, adults: 1, children: 0 };
  if (d.group_type === 'couple' && typeof d.couples === 'number') return { couples: d.couples, adults: d.couples * 2, children: d.children };
  return { couples: null, adults: d.adults, children: d.children };
}
const endOf = (r: DreamRequest) => (r.start_date ? addDays(r.start_date, nightsOf(r.stops)) : '');

const rowOf = (d: DreamInput) => ({
  locale: d.locale, name: cleanText(d.name, 120), phone: d.phone, email: d.email || null, group_type: d.group_type || null, ...people(d),
  // Abroad it is a flight with or without our ticket; buses, trains and a boarding point are for trips inside Bangladesh.
  region: d.region || null, air_ticket: d.region === 'international' ? d.air_ticket || null : null,
  boarding: d.boarding && d.region !== 'international' ? cleanText(d.boarding, 160) : null, stops: JSON.stringify(d.stops.map((s) => ({ place: cleanText(s.place, 120), nights: s.nights }))),
  start_date: d.start_date || null, flexible: d.flexible ? 1 : 0, transport: JSON.stringify(d.region === 'international' ? [] : d.transport), stay_class: d.stay_class || null,
  rooms: typeof d.rooms === 'number' ? d.rooms : null, stay_wish: d.stay_wish ? cleanText(d.stay_wish, 255) : null, meals: d.meals || null, wishes: JSON.stringify(d.wishes),
  budget: typeof d.budget === 'number' && d.budget > 0 ? d.budget : null, budget_per: d.budget_per, message: d.message ? cleanText(d.message, 3000) : null,
});

export async function createRequest(d: DreamInput, o: { source: string; ip?: string | null; by?: number | null }): Promise<{ id: number; reference: string }> {
  const row = rowOf(d);
  for (let i = 0; i < 5; i++) {
    const reference = newReference().replace(/^VC/, 'DT');
    const all: Raw = { reference, source: o.source, ip: o.ip ?? null, created_by: o.by ?? null, ...row };
    try {
      const res = await execute(`INSERT INTO tour_requests (${Object.keys(all).join(', ')}) VALUES (${Object.keys(all).map(() => '?').join(', ')})`, Object.values(all));
      return { id: res.insertId, reference };
    } catch (e) { if ((e as { code?: string }).code !== 'ER_DUP_ENTRY') throw e; }
  }
  throw new Error('Could not allocate a reference');
}
export async function updateRequest(id: number, d: DreamInput & { source?: string }) {
  const row: Raw = { ...rowOf(d), ...(d.source ? { source: d.source } : {}) };
  await execute(`UPDATE tour_requests SET ${Object.keys(row).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...Object.values(row), id]);
}

const route = (stops: Stop[]) => stops.map((s) => `${s.place}${s.nights ? ` (${s.nights} রাত)` : ''}`).join(' → ');
const money = (n: number) => `৳${Math.round(n).toLocaleString('en-IN')}`;

/** One Telegram message, one popup and one phone notification for everyone who works on dream tours. */
export function queueDreamAlert(id: number) {
  const t = setTimeout(async () => {
    try {
      const claim = await execute('UPDATE tour_requests SET telegram_at = NOW() WHERE id = ? AND telegram_at IS NULL', [id]);
      const r = claim.affectedRows ? await getRequest(id) : null;
      if (!r) return;
      const url = `/erp/custom-tours/${id}`;
      for (const u of await staffWho(can.customTours)) await notifyPerson(u.id, 0, { kind: 'dream', title: `${r.name} · ${r.stops.map((s) => s.place).join(', ')}`, body: `${r.reference} · ${r.adults + r.children} জন${r.start_date ? ` · ${dmy(r.start_date)}` : ''}`, url });
      if (!(await notifySettings()).telegram_enabled) return;
      await sendTelegram([
        `✨ <b>নতুন কাস্টম ট্যুর রিকোয়েস্ট</b> · ${esc(r.reference)}`,
        `👤 ${esc(r.name)} · 📞 ${esc(r.phone)}`,
        `🗺 ${r.region === 'international' ? 'বিদেশ: ' : ''}${r.boarding ? `${esc(r.boarding)} → ` : ''}${esc(route(r.stops))}`,
        `📅 ${r.start_date ? `${dmy(r.start_date)}${endOf(r) !== r.start_date ? ` থেকে ${dmy(endOf(r))}` : ''}` : 'তারিখ ঠিক হয়নি'}${r.flexible ? ' (আগে-পরে হতে পারে)' : ''}`,
        `👥 ${r.couples ? `${r.couples} কাপল, ` : ''}${r.adults} জন বড়${r.children ? `, ${r.children} শিশু` : ''}${r.group_type ? ` · ${labelOf(GROUPS, r.group_type, 'bn')}` : ''}`,
        r.air_ticket ? `✈️ ${labelOf(AIR, r.air_ticket, 'bn')}` : '',
        r.transport.length ? `🚌 ${r.transport.map((x) => labelOf(TRANSPORT, x, 'bn')).join(', ')}` : '',
        r.stay_class || r.stay_wish ? `🛏 ${[labelOf(STAY, r.stay_class, 'bn'), r.stay_wish ? esc(r.stay_wish) : ''].filter(Boolean).join(' · ')}` : '',
        r.budget ? `💰 বাজেট ${money(r.budget)} ${r.budget_per === 'person' ? 'জনপ্রতি' : 'মোট'}` : '',
        r.message ? `📝 ${esc(r.message.slice(0, 300))}` : '',
      ].filter(Boolean).join('\n'), { text: 'ERP-এ খুলুন', url: `${siteUrl()}${url}` });
    } catch (e) { console.error('dream alert', id, (e as Error).message); }
  }, 1000);
  t.unref?.();
}

// ---------------------------------------------------------------- tour plans

export type PlanRow = {
  id: number; plan_no: string; token: string; request_id: number | null; status: string; lang: 'bn' | 'en'; name: string; phone: string; title: string; data: PlanData;
  total: number; valid_until: string | null; booking_id: number | null; sent_at: string | null; viewed_at: string | null; accepted_at: string | null; created_by: number | null; created_at: string; updated_at: string;
};
const toPlan = (r: Raw): PlanRow => ({ ...(r as PlanRow), data: cleanPlan(parseJson(r.data, {})), total: Number(r.total), valid_until: r.valid_until ? String(r.valid_until).slice(0, 10) : null });
export const getPlan = async (id: number) => { const r = await queryOne<Raw>('SELECT * FROM tour_plans WHERE id = ?', [id]); return r ? toPlan(r) : null; };
export const getPlanByToken = async (token: string) => { const r = /^[a-f0-9]{32}$/.test(token) ? await queryOne<Raw>('SELECT * FROM tour_plans WHERE token = ?', [token]) : null; return r ? toPlan(r) : null; };

const num = (v: unknown, min: number, max: number, d = min) => { const n = Number(v); return v === '' || v === null || v === undefined || !Number.isFinite(n) ? d : Math.min(max, Math.max(min, n)); };
const int = (v: unknown, min: number, max: number, d = min) => Math.round(num(v, min, max, d));
const txt = (v: unknown, max: number) => cleanText(v, max).trim();
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : '');
const list = (v: unknown, n: number): Raw[] => (Array.isArray(v) ? v.slice(0, n).map((x) => (x && typeof x === 'object' ? x : {})) : []);
const texts = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.slice(0, n).map((x) => txt(x, max)).filter(Boolean) : []);

/** Whatever the browser sends (or an older row holds) becomes a safe, complete plan. */
export function cleanPlan(x: Raw): PlanData {
  const d = emptyPlan();
  const cover = txt(x.cover, 500);
  return {
    cover: /^(\/(seed|uploads|brand)\/|https:\/\/)[^\s"'()]+$/.test(cover) ? cover : '', intro: txt(x.intro, 1200),
    adults: int(x.adults, 1, 500, d.adults), children: int(x.children, 0, 500), boarding: txt(x.boarding, 160), ret: txt(x.ret, 160),
    stops: list(x.stops, 12).map((s) => ({ place: txt(s.place, 120), nights: int(s.nights, 0, 60) })).filter((s) => s.place),
    start: day(x.start), end: day(x.end), show: ['items', 'groups', 'total'].includes(x.show) ? x.show : 'items',
    items: list(x.items, 80).map((i): PlanItem => ({
      g: (ITEM_GROUPS as readonly string[]).includes(i.g) ? (i.g as ItemGroup) : 'other', title: txt(i.title, 200), note: txt(i.note, 255), unit: (UNITS as readonly string[]).includes(i.unit) ? (i.unit as Unit) : 'item',
      qty: num(i.qty, 0, 1000, 1), times: num(i.times, 0, 365, 1), rate: num(i.rate, 0, 100_000_000), cost: i.cost === null || i.cost === undefined || i.cost === '' ? null : num(i.cost, 0, 100_000_000),
    })).filter((i) => i.title || i.rate),
    discount: num(x.discount, 0, 100_000_000), discount_note: txt(x.discount_note, 120),
    days: list(x.days, 40).map((s) => ({ title: txt(s.title, 160), place: txt(s.place, 120), text: txt(s.text, 1500), stay: txt(s.stay, 160), b: txt(s.b, 120), l: txt(s.l, 120), d: txt(s.d, 120) })),
    includes: texts(x.includes, 40, 200), excludes: texts(x.excludes, 40, 200),
    options: list(x.options, 12).map((o) => ({ title: txt(o.title, 160), note: txt(o.note, 255), price: num(o.price, 0, 100_000_000), per: o.per === 'total' ? 'total' as const : 'person' as const })).filter((o) => o.title),
    answers: list(x.answers, 20).map((a) => ({ q: txt(a.q, 500), a: txt(a.a, 1500) })).filter((a) => a.q || a.a),
    terms: texts(x.terms, 30, 500), note: txt(x.note, 800), advance: int(x.advance, 0, 100), methods: x.methods !== false,
  };
}

/** A new plan, started from a guest's request when there is one: route, dates, days, people and their questions are filled in. */
export async function createPlan(by: number, o: { request?: DreamRequest | null; from?: PlanRow | null; lang?: 'bn' | 'en' }): Promise<number> {
  const r = o.request;
  const lang = o.from?.lang ?? r?.locale ?? o.lang ?? 'bn';
  const s = await getSettings() as Raw;
  const def = s.tour_plan || {};
  let data: PlanData;
  if (o.from) data = o.from.data;
  else {
    const terms = lines(def[`terms_${lang}`]);
    data = { ...emptyPlan(), terms: terms.length ? terms : DEFAULT_TERMS[lang], note: def[`note_${lang}`] || '', advance: Number(def.advance) || paySettings(s.booking).advancePercent };
    if (r) {
      const nights = nightsOf(r.stops);
      data = { ...data, adults: r.adults, children: r.children, boarding: r.boarding || '', ret: r.boarding || '', stops: r.stops, start: r.start_date || '', end: r.start_date ? addDays(r.start_date, nights) : '' };
      const bn = lang === 'bn';
      data.days = daysFromStops(r.stops, lang);
      const people = r.adults + r.children;
      for (const x of r.stops) if (x.nights) data.items.push({ g: 'stay', title: [r.stay_wish, x.place].filter(Boolean).join(', '), note: labelOf(STAY, r.stay_class, lang), unit: 'room', qty: r.rooms || Math.max(1, Math.ceil(r.adults / 2)), times: x.nights, rate: 0, cost: null });
      if (r.air_ticket === 'with') data.items.push({ g: 'transport', title: bn ? 'এয়ার টিকেট' : 'Air ticket', note: bn ? 'যাওয়া ও আসা' : 'Return', unit: 'person', qty: people, times: 1, rate: 0, cost: null });
      for (const x of r.transport.slice(0, 1)) data.items.push({ g: 'transport', title: labelOf(TRANSPORT, x, lang), note: bn ? 'যাওয়া ও আসা' : 'Return', unit: x === 'car' ? 'vehicle' : 'person', qty: x === 'car' ? 1 : people, times: 1, rate: 0, cost: null });
      data.answers = questionsIn(r.message || '').map((q) => ({ q, a: '' }));
    }
    const first = data.stops[0]?.place;
    if (first) data.cover = (await coverFor(data.stops.map((x) => x.place))) || '';
  }
  const title = o.from?.title ?? (r?.stops.length ? r.stops.map((x) => x.place).join(lang === 'bn' ? ' ও ' : ' & ') : lang === 'bn' ? 'আপনার ট্যুর প্ল্যান' : 'Your tour plan');
  const valid = addDays(dhakaToday(), Number(def.valid_days) || 7);
  for (let i = 0; i < 5; i++) {
    try {
      const res = await execute('INSERT INTO tour_plans (plan_no, token, request_id, lang, name, phone, title, data, total, valid_until, created_by, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [newReference().replace(/^VC/, 'TP'), crypto.randomBytes(16).toString('hex'), r?.id ?? o.from?.request_id ?? null, lang, r?.name ?? o.from?.name ?? '', r?.phone ?? o.from?.phone ?? '', title.slice(0, 200), JSON.stringify(data), planTotals(data).total, valid, by, by]);
      if (r && r.status === 'new') await execute("UPDATE tour_requests SET status = 'planning' WHERE id = ?", [r.id]);
      return res.insertId;
    } catch (e) { if ((e as { code?: string }).code !== 'ER_DUP_ENTRY') throw e; }
  }
  throw new Error('Could not allocate a plan number');
}

/** A photo of the place from our own destinations, when the name matches. */
async function coverFor(places: string[]): Promise<string | null> {
  const all = await query<{ name_bn: string; name_en: string | null; cover_image: string }>("SELECT name_bn, name_en, cover_image FROM destinations WHERE cover_image IS NOT NULL AND cover_image <> ''").catch(() => []);
  for (const p of places) {
    const k = p.toLowerCase().trim();
    const hit = all.find((d) => [d.name_bn, d.name_en].some((n) => n && (k.includes(n.toLowerCase()) || n.toLowerCase().includes(k))));
    if (hit) return hit.cover_image;
  }
  return null;
}

export type PlanBusiness = { name: string; address: string; phone: string; email: string; website: string; whatsapp: string; logo: string; methods: { title: string; details: [string, string][] }[] };
export async function planBusiness(lang: Locale): Promise<PlanBusiness> {
  const s = await getSettings() as Raw;
  const b = s.business || {};
  const v = (k: string) => String((lang === 'en' ? b[`${k}_en`] : b[`${k}_bn`]) || b[`${k}_en`] || '');
  return {
    name: v('name') || 'VromonChokro', address: v('address'), phone: [b.phone_primary, b.phone_alt].filter(Boolean).join(', '), email: b.email || '', website: siteUrl(s.seo).replace(/^https?:\/\//, ''), whatsapp: b.whatsapp || '', logo: s.invoice?.logo || '',
    methods: (await publicMethods(lang)).filter((m) => m.kind === 'manual' && m.details.length).map((m) => ({ title: m.title, details: m.details })),
  };
}
/** Name, contact and logo for the guest's own trip PDF. */
export async function tripBusiness(lang: Locale) {
  const [b, s] = await Promise.all([planBusiness(lang), getSettings() as Promise<Raw>]);
  const own = s.appearance?.site_logo;
  return { name: b.name, address: b.address, phone: b.phone, email: b.email, website: b.website, logo: typeof own === 'string' && own.startsWith('/uploads/') ? own : '/brand/logo-white.png' };
}
export const planUrl = (p: Pick<PlanRow, 'lang' | 'token'>) => `${siteUrl()}${lp(p.lang, `/plan/${p.token}`)}`;

export type CatalogItem = { key: string; g: ItemGroup; title: string; note: string; unit: Unit; rate: number; cost: number | null; from: 'saved' | 'room' | 'service' };
const KIND_GROUP: Record<string, ItemGroup> = { food: 'food', transport: 'transport', ticket: 'activity', service: 'other', other: 'other' };

/** Everything with a price staff can put in a plan: saved prices, our rooms and houseboats, services and food. */
export async function planCatalog(lang: 'bn' | 'en'): Promise<CatalogItem[]> {
  const n = (c: string) => (lang === 'bn' ? `COALESCE(NULLIF(${c}_bn, ''), ${c}_en)` : `COALESCE(NULLIF(${c}_en, ''), ${c}_bn)`);
  const [saved, rooms, services] = await Promise.all([
    query<Raw>('SELECT * FROM plan_prices ORDER BY updated_at DESC LIMIT 500').catch(() => []),
    query<Raw>(`SELECT r.id, ${n('p.name')} AS prop, ${n('r.name')} AS room, r.price_per_night, r.max_guests, r.pricing_mode, r.person_rates, p.price_from FROM property_rooms r JOIN properties p ON p.id = r.property_id WHERE r.is_active = 1 ORDER BY p.sort_order, p.id, r.sort_order, r.id LIMIT 1000`).catch(() => []),
    query<Raw>(`SELECT id, kind, ${n('name')} AS name, ${n('unit')} AS unit, price FROM service_catalog WHERE is_active = 1 ORDER BY sort_order, id`).catch(() => []),
  ]);
  const unitOf = (u: string | null): Unit => (/person|জন|plate|head/i.test(u || '') ? 'person' : /trip|ট্রিপ/i.test(u || '') ? 'trip' : 'item');
  return [
    ...saved.map((r): CatalogItem => ({ key: `p${r.id}`, g: r.grp, title: r.title, note: r.note || '', unit: r.unit, rate: Number(r.rate), cost: r.cost === null ? null : Number(r.cost), from: 'saved' })),
    ...rooms.map((r): CatalogItem => {
      // Priced per person: the price for two in the room; staff change it when more people share.
      const rates = r.pricing_mode === 'person' ? parseJson<{ g: number; p: number }[]>(r.person_rates, []) : [];
      const two = rates.find((x) => Number(x.g) === 2) || rates[0];
      return { key: `r${r.id}`, g: 'stay', title: `${r.prop} · ${r.room}`, note: '', unit: two ? 'person' : 'room', rate: Number(two?.p ?? r.price_per_night ?? r.price_from ?? 0), cost: null, from: 'room' };
    }),
    ...services.map((r): CatalogItem => ({ key: `s${r.id}`, g: KIND_GROUP[r.kind] || 'other', title: r.name, note: r.unit || '', unit: unitOf(r.unit), rate: Number(r.price), cost: null, from: 'service' })),
  ];
}

/** A saved package as a starting point: days, what is included, cover and starting price. */
export async function planFromTour(id: number, lang: 'bn' | 'en') {
  const t = await queryOne<Raw>('SELECT * FROM tours WHERE id = ?', [id]);
  if (!t) return null;
  const v = (r: Raw, k: string) => String((lang === 'bn' ? r[`${k}_bn`] : r[`${k}_en`]) || r[`${k}_${lang === 'bn' ? 'en' : 'bn'}`] || '').trim();
  return {
    title: v(t, 'title'), cover: t.cover_image || '', includes: lines(v(t, 'inclusions')), excludes: lines(v(t, 'exclusions')), price: t.price_from === null ? 0 : Number(t.price_from), duration: v(t, 'duration'),
    days: parseJson<Raw[]>(t.itinerary, []).map((x) => ({ title: v(x, 'title'), place: '', text: v(x, 'body'), stay: '', b: '', l: '', d: '' })),
  };
}

/** Short text for WhatsApp with the link to the plan. */
export function planMessage(p: PlanRow, business: string): string {
  return p.lang === 'bn'
    ? `আসসালামু আলাইকুম ${p.name}। আপনার "${p.title}" ট্যুর প্ল্যান ও খরচের হিসাব এখানে: ${planUrl(p)}\n\nকিছু বদলাতে চাইলে এখানেই জানাবেন।\n${business}`
    : `Hello ${p.name}. Here is your tour plan and price for "${p.title}": ${planUrl(p)}\n\nTell us here if you want to change anything.\n${business}`;
}

/** What the request says, as rows for the request sheet. */
export function requestFacts(r: DreamRequest): [string, string][] {
  const l = 'en' as const;
  return ([
    ['Trip', r.region ? REGIONS[r.region][l] : ''], ['Starts from', r.boarding || ''],
    ['Travel date', `${r.start_date ? dmy(r.start_date) : 'Not decided'}${r.flexible ? ' (can move a few days)' : ''}`],
    ['Return date', endOf(r) && endOf(r) !== r.start_date ? dmy(endOf(r)) : ''],
    ['Length', nightsOf(r.stops) ? `${nightsOf(r.stops)} nights` : 'Day trip'],
    ['People', `${r.couples ? `${r.couples} couple${r.couples > 1 ? 's' : ''}, ` : ''}${r.adults} adult${r.adults > 1 ? 's' : ''}${r.children ? `, ${r.children} child${r.children > 1 ? 'ren' : ''}` : ''}${r.group_type ? ` · ${labelOf(GROUPS, r.group_type, l)}` : ''}`],
    ['Air ticket', labelOf(AIR, r.air_ticket, l)], ['Travel by', r.transport.map((x) => labelOf(TRANSPORT, x, l)).join(', ')],
    ['Kind of stay', labelOf(STAY, r.stay_class, l)], ['Rooms', r.rooms ? String(r.rooms) : ''], ['Resort or room they want', r.stay_wish || ''],
    ['Meals', labelOf(MEALS, r.meals, l)], ['They would like', r.wishes.map((x) => labelOf(WISHES, x, l)).join(', ')],
    ['Budget', r.budget ? `${money(r.budget)} ${r.budget_per === 'person' ? 'per person' : 'in total'}` : ''], ['Came from', SOURCES[r.source] || r.source],
  ] as [string, string][]).filter(([, v]) => v);
}
