// Dream tours: the custom trip a guest asks for, and the tour plan (quotation) staff send back. Safe on both sides.

export type L2 = { bn: string; en: string };
export type Stop = { place: string; nights: number };

export const GROUPS: Record<string, L2> = {
  couple: { bn: 'কাপল', en: 'Couple' }, family: { bn: 'পরিবার', en: 'Family' }, friends: { bn: 'বন্ধুরা', en: 'Friends' },
  office: { bn: 'অফিস / প্রতিষ্ঠান', en: 'Office / company' }, solo: { bn: 'একা', en: 'Solo' },
};
export const TRANSPORT: Record<string, L2> = {
  ac_bus: { bn: 'এসি বাস', en: 'AC bus' }, bus: { bn: 'নন-এসি বাস', en: 'Non-AC bus' }, train: { bn: 'ট্রেন', en: 'Train' },
  launch: { bn: 'লঞ্চ / জাহাজ', en: 'Launch / ship' }, air: { bn: 'বিমান', en: 'Flight' }, car: { bn: 'প্রাইভেট গাড়ি / মাইক্রো', en: 'Private car / microbus' },
};
export const STAY: Record<string, L2> = {
  budget: { bn: 'সাশ্রয়ী', en: 'Budget' }, standard: { bn: 'স্ট্যান্ডার্ড', en: 'Standard' }, premium: { bn: 'প্রিমিয়াম', en: 'Premium' }, luxury: { bn: 'লাক্সারি', en: 'Luxury' },
};
export const MEALS: Record<string, L2> = {
  all: { bn: 'তিন বেলা খাবারসহ', en: 'All meals included' }, breakfast: { bn: 'শুধু সকালের নাস্তা', en: 'Breakfast only' },
  none: { bn: 'খাবার নিজেরা দেখব', en: 'We will eat on our own' }, unsure: { bn: 'আপনারা সাজেস্ট করুন', en: 'Please suggest' },
};
export const WISHES: Record<string, L2> = {
  sea: { bn: 'সমুদ্রের পাশে থাকা', en: 'Stay by the sea' }, clouds: { bn: 'মেঘ দেখা যায় এমন রুম', en: 'Room with a cloud view' }, hills: { bn: 'পাহাড় ও ঝরনা', en: 'Hills and waterfalls' },
  boat: { bn: 'নৌকা / হাউসবোট', en: 'Boat or houseboat' }, bbq: { bn: 'বারবিকিউ / ক্যাম্পফায়ার', en: 'BBQ or campfire' }, photo: { bn: 'ফটোগ্রাফি', en: 'Photography' },
  honeymoon: { bn: 'হানিমুন সাজসজ্জা', en: 'Honeymoon decoration' }, kids: { bn: 'বাচ্চাদের জন্য সুবিধা', en: 'Good for children' }, elders: { bn: 'বয়স্কদের জন্য আরামদায়ক', en: 'Comfortable for elders' },
  visa: { bn: 'ভিসার কাজে সাহায্য', en: 'Help with the visa' }, guide: { bn: 'সাথে গাইড', en: 'A guide with us' }, quiet: { bn: 'নিরিবিলি জায়গা', en: 'Quiet places' }, shopping: { bn: 'কেনাকাটা', en: 'Shopping' },
};
export type Region = 'domestic' | 'international';
export const REGIONS: Record<Region, L2> = { domestic: { bn: 'বাংলাদেশে', en: 'In Bangladesh' }, international: { bn: 'দেশের বাইরে', en: 'Abroad' } };
export const AIR: Record<string, L2> = { with: { bn: 'এয়ার টিকেটসহ', en: 'With air ticket' }, without: { bn: 'এয়ার টিকেট ছাড়া', en: 'Without air ticket' } };

/** Wishes that make sense for this trip: no decoration for an office tour, no visa inside Bangladesh. */
export function wishesFor(region: string, group: string): string[] {
  return Object.keys(WISHES).filter((k) => !(k === 'visa' && region !== 'international') && !(k === 'honeymoon' && group && group !== 'couple') && !(k === 'kids' && ['couple', 'solo'].includes(group)));
}
/** Which well-known hotel to name as an example, by the first place chosen (keys of plan.hotels in the website text). */
const HOTEL_AT: [string, RegExp][] = [
  ['coxs', /cox|কক্স/i], ['sajek', /sajek|সাজেক/i], ['sreemangal', /sreemangal|srimangal|শ্রীমঙ্গল/i], ['nepal', /nepal|kathmandu|pokhara|নেপাল|কাঠমান্ডু|পোখারা/i],
  ['malaysia', /malaysia|kuala|langkawi|মালয়েশিয়া|কুয়ালা/i], ['thailand', /thailand|bangkok|phuket|pattaya|থাইল্যান্ড|ব্যাংকক|ফুকেট/i], ['singapore', /singapore|সিঙ্গাপুর/i], ['srilanka', /sri ?lanka|colombo|শ্রীলঙ্কা|শ্রীলংকা/i],
];
export const hotelKey = (place: string | undefined, region: string) => (place && HOTEL_AT.find(([, re]) => re.test(place.normalize('NFC')))?.[0]) || (region === 'international' ? 'abroad' : 'bd');

export const SOURCES: Record<string, string> = { website: 'Website', whatsapp: 'WhatsApp', phone: 'Phone', facebook: 'Facebook', office: 'Office visit' };
export const REQUEST_STATUS: Record<string, string> = { new: 'New', planning: 'Making the plan', offered: 'Plan sent', accepted: 'Guest agreed', booked: 'Booked', closed: 'Closed' };
export const PLAN_STATUS: Record<string, string> = { draft: 'Draft', sent: 'Sent', accepted: 'Guest agreed', booked: 'Booked', closed: 'Closed' };

export const labelOf = (map: Record<string, L2>, k: string | null | undefined, lang: 'bn' | 'en') => (k && map[k] ? map[k][lang] : k || '');

// ---------------------------------------------------------------- tour plan

export const ITEM_GROUPS = ['stay', 'transport', 'food', 'activity', 'other'] as const;
export type ItemGroup = (typeof ITEM_GROUPS)[number];
export const GROUP_LABEL: Record<ItemGroup, L2> = {
  stay: { bn: 'থাকা', en: 'Stay' }, transport: { bn: 'যাতায়াত', en: 'Transport' }, food: { bn: 'খাবার', en: 'Food' },
  activity: { bn: 'ঘোরাঘুরি ও অ্যাক্টিভিটি', en: 'Sightseeing & activities' }, other: { bn: 'অন্যান্য', en: 'Other' },
};
export const UNITS = ['person', 'room', 'vehicle', 'boat', 'trip', 'item'] as const;
export type Unit = (typeof UNITS)[number];
export const UNIT_LABEL: Record<Unit, L2> = {
  person: { bn: 'জন', en: 'person' }, room: { bn: 'রুম', en: 'room' }, vehicle: { bn: 'গাড়ি', en: 'vehicle' }, boat: { bn: 'বোট', en: 'boat' }, trip: { bn: 'ট্রিপ', en: 'trip' }, item: { bn: 'টি', en: 'item' },
};
/** What "times" counts: nights for rooms, days for a car, meals for food. */
export const TIMES_LABEL: Record<ItemGroup, L2> = {
  stay: { bn: 'রাত', en: 'night' }, transport: { bn: 'বার', en: 'time' }, food: { bn: 'বেলা', en: 'meal' }, activity: { bn: 'বার', en: 'time' }, other: { bn: 'বার', en: 'time' },
};

export type PlanItem = { g: ItemGroup; title: string; note: string; unit: Unit; qty: number; times: number; rate: number; /** Ours only, never shown to the guest. */ cost: number | null };
export type PlanDay = { title: string; place: string; text: string; stay: string; b: string; l: string; d: string };
export type PlanOption = { title: string; note: string; price: number; per: 'person' | 'total' };
export type PlanData = {
  cover: string; intro: string;
  adults: number; children: number;
  boarding: string; ret: string; stops: Stop[]; start: string; end: string;
  /** How much of the price the guest sees: every line, one sum per part, or only the total. */
  show: 'items' | 'groups' | 'total';
  items: PlanItem[]; discount: number; discount_note: string;
  days: PlanDay[]; includes: string[]; excludes: string[]; options: PlanOption[];
  answers: { q: string; a: string }[]; terms: string[]; note: string;
  /** Advance in percent of the total; 0 = not shown. */
  advance: number; methods: boolean;
};

export const emptyPlan = (): PlanData => ({
  cover: '', intro: '', adults: 2, children: 0, boarding: '', ret: '', stops: [], start: '', end: '', show: 'items', items: [], discount: 0, discount_note: '',
  days: [], includes: [], excludes: [], options: [], answers: [], terms: [], note: '', advance: 0, methods: true,
});

export const lineAmount = (i: Pick<PlanItem, 'qty' | 'times' | 'rate'>) => Math.round((i.qty || 0) * (i.times || 0) * (i.rate || 0));
export function planTotals(p: Pick<PlanData, 'items' | 'discount' | 'adults' | 'children' | 'advance'>) {
  const groups = ITEM_GROUPS.map((g) => ({ g, items: p.items.filter((i) => i.g === g), sum: p.items.filter((i) => i.g === g).reduce((s, i) => s + lineAmount(i), 0) })).filter((x) => x.items.length);
  const subtotal = groups.reduce((s, g) => s + g.sum, 0);
  const total = Math.max(0, subtotal - (p.discount || 0));
  const people = Math.max(1, (p.adults || 0) + (p.children || 0));
  const priced = p.items.filter((i) => i.cost !== null && i.cost !== undefined);
  const cost = priced.reduce((s, i) => s + Math.round(i.qty * i.times * (i.cost || 0)), 0);
  return { groups, subtotal, total, people, perPerson: Math.round(total / people), advance: Math.round((total * (p.advance || 0)) / 100), cost, profit: total - cost, costKnown: p.items.length > 0 && priced.length === p.items.length };
}

export const nightsOf = (stops: Stop[]) => stops.reduce((s, x) => s + (x.nights || 0), 0);
export const addDays = (iso: string, n: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** "2 nights 3 days" for the trip. */
export function tripLength(p: Pick<PlanData, 'stops' | 'days' | 'start' | 'end'>): { nights: number; days: number } {
  const nights = p.start && p.end && p.end >= p.start ? Math.round((Date.parse(p.end) - Date.parse(p.start)) / 86400000) : nightsOf(p.stops);
  return { nights, days: Math.max(p.days.length, nights + (nights || p.days.length ? 1 : 0)) };
}

/** A first draft of the days from the route: arrive, look around, travel back. Staff fill in the rest. */
export function daysFromStops(stops: Stop[], lang: 'bn' | 'en'): PlanDay[] {
  const bn = lang === 'bn';
  const empty = { text: '', b: '', l: '', d: '' };
  const out: PlanDay[] = stops.flatMap((s) => Array.from({ length: Math.max(1, s.nights) }, (_, i) => ({
    ...empty, place: s.place, stay: s.nights ? s.place : '',
    title: i ? (bn ? `${s.place} ঘুরে দেখা` : `Explore ${s.place}`) : bn ? `${s.place} পৌঁছানো` : `Arrive in ${s.place}`,
  })));
  if (nightsOf(stops)) out.push({ ...empty, title: bn ? 'ফেরার দিন' : 'Way back', place: '', stay: '' });
  return out;
}

/** What the guest may see: no cost price, and no line prices when staff chose to show only sums or only the total. */
export type PlanView = Omit<PlanData, 'items'> & { groups: { g: ItemGroup; sum: number | null; items: (Omit<PlanItem, 'cost'> & { amount: number | null })[] }[]; subtotal: number; total: number; people: number; perPerson: number; advanceSum: number };
export function guestView(p: PlanData): PlanView {
  const t = planTotals(p);
  const { items: _items, ...rest } = p; void _items;
  return {
    ...rest, subtotal: t.subtotal, total: t.total, people: t.people, perPerson: t.perPerson, advanceSum: t.advance, discount: p.show === 'total' ? 0 : p.discount, discount_note: p.show === 'total' ? '' : p.discount_note,
    groups: p.show === 'total' ? [] : t.groups.map((g) => ({
      g: g.g, sum: g.sum,
      items: g.items.map(({ cost: _cost, ...i }) => { void _cost; return p.show === 'items' ? { ...i, amount: lineAmount(i) } : { ...i, rate: 0, amount: null }; }),
    })),
  };
}

/** Ready-made lines to tick in the builder; staff can type anything else. */
export const INCLUDE_PRESETS: L2[] = [
  { bn: 'যাওয়া-আসার টিকেট', en: 'Return tickets' }, { bn: 'হোটেল / রিসোর্টে থাকা', en: 'Hotel / resort stay' }, { bn: 'সকালের নাস্তা', en: 'Breakfast' }, { bn: 'দুপুর ও রাতের খাবার', en: 'Lunch and dinner' },
  { bn: 'লোকাল যাতায়াত (জিপ / অটো)', en: 'Local transport (jeep / auto)' }, { bn: 'জাহাজ / বোট ভাড়া', en: 'Ship / boat fare' }, { bn: 'প্রবেশ ফি ও পারমিট', en: 'Entry fees and permits' }, { bn: 'অভিজ্ঞ গাইড', en: 'Experienced guide' },
  { bn: 'বারবিকিউ নাইট', en: 'BBQ night' }, { bn: 'ওয়েলকাম ড্রিংক', en: 'Welcome drink' },
];
export const EXCLUDE_PRESETS: L2[] = [
  { bn: 'ব্যক্তিগত খরচ', en: 'Personal expenses' }, { bn: 'কেনাকাটা', en: 'Shopping' }, { bn: 'যাত্রাপথের খাবার', en: 'Food on the way' }, { bn: 'প্ল্যানে লেখা নেই এমন রাইড বা অ্যাক্টিভিটি', en: 'Rides or activities not in this plan' },
  { bn: 'টিপস', en: 'Tips' }, { bn: 'ওষুধ ও চিকিৎসা', en: 'Medicine and treatment' }, { bn: 'ভিসা ও বিমান টিকেট', en: 'Visa and air tickets' }, { bn: 'বাড়তি রুম বা রুম আপগ্রেড', en: 'Extra room or room upgrade' },
];
export const DEFAULT_TERMS: Record<'bn' | 'en', string[]> = {
  bn: [
    'এই প্ল্যানের দাম উল্লেখ করা তারিখ পর্যন্ত। তারপর দাম বদলাতে পারে।',
    'রুম, গাড়ি ও টিকেট বুকিং নিশ্চিত করার সময় খালি থাকা সাপেক্ষে।',
    'লোকসংখ্যা, তারিখ, রিসোর্ট, গাড়ি বা খাবার বদলালে মোট খরচও বদলাবে।',
    'আবহাওয়া, রাস্তা বা সরকারি নির্দেশনার কারণে ঘোরার ক্রম বদলাতে হতে পারে।',
  ],
  en: [
    'The price in this plan holds until the date shown. After that it may change.',
    'Rooms, vehicles and tickets depend on what is free when the booking is confirmed.',
    'A change in the number of people, dates, resort, vehicle or meals changes the total.',
    'The order of visits may change because of weather, road conditions or government instructions.',
  ],
};

/** Pulls the questions out of a pasted WhatsApp message: numbered lines, or lines that end with a question mark. */
export function questionsIn(text: string): string[] {
  const out: string[] = [];
  let open = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/[*_]/g, '').trim();
    if (!line) { open = false; continue; }
    const m = /^(?:[0-9০-৯]{1,2})\s*[.)।:-]\s*(.+)$/.exec(line);
    if (m) { out.push(m[1].trim()); open = !/[?？]$/.test(m[1]); }
    else if (open && out.length) { out[out.length - 1] += ` ${line}`; if (/[?？]$/.test(line)) open = false; }
    else if (/[?？]$/.test(line)) out.push(line);
  }
  return [...new Set(out)].slice(0, 20);
}
