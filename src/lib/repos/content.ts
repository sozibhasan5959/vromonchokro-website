import 'server-only';
import { unstable_cache } from 'next/cache';
import { query, queryOne, PUBLISHED } from '../db';
import { parseJson } from '../i18n';
import { waNumber } from '../phone';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>;

// Public reads are cached in-process and invalidated with revalidateTag('content') whenever the admin saves.
const TAG = 'content';
const cached = <A extends unknown[], R>(fn: (...a: A) => Promise<R>, key: string) =>
  unstable_cache(fn, [key], { tags: [TAG], revalidate: 300 });

// ---------------------------------------------------------------- settings
export const getSettings = cached(async () => {
  const rows = await query<{ setting_key: string; setting_value: string }>('SELECT setting_key, setting_value FROM settings');
  const out: Record<string, any> = {};
  for (const r of rows) out[r.setting_key] = parseJson(r.setting_value, {});
  // Typed as +880..., 01... or with spaces: every wa.me link and "+..." label needs the plain number with country code.
  if (out.business?.whatsapp) out.business = { ...out.business, whatsapp: waNumber(String(out.business.whatsapp)) };
  return out as {
    business: Row; social: Row; seo: Row; stats: { value: string; label_bn: string; label_en: string }[];
    announcement: Row; footer: Row; integrations: Row; invoice?: Row; booking?: Row; media?: Row; appearance?: Row; hero?: Row; customize?: Row; ui_text?: { bn?: Record<string, string>; en?: Record<string, string> };
  };
}, 'settings');

export const getMenu = cached(async () => {
  const rows = await query<Row>('SELECT * FROM menu_items WHERE is_visible = 1 ORDER BY location, sort_order, id');
  const byLoc: Record<string, Row[]> = {};
  const byId = new Map<number, Row>();
  for (const r of rows) byId.set(r.id, { ...r, children: [] as Row[] });
  for (const r of byId.values()) {
    if (r.parent_id && byId.has(r.parent_id)) byId.get(r.parent_id)!.children.push(r);
    else (byLoc[r.location] ||= []).push(r);
  }
  return byLoc;
}, 'menu');

export const getHomeSections = cached(
  async () => query<Row>('SELECT * FROM home_sections ORDER BY sort_order, id'),
  'home-sections',
);

export const getPageSeo = cached(async (key: string) => queryOne<Row>('SELECT * FROM page_seo WHERE page_key = ?', [key]), 'page-seo');

export const getPage = cached(
  async (slug: string) => queryOne<Row>(`SELECT * FROM pages WHERE slug = ? AND ${PUBLISHED}`, [slug]),
  'page',
);

export const getHeroSlides = cached(
  async () => query<Row>(`SELECT * FROM hero_slides WHERE ${PUBLISHED} ORDER BY sort_order, id`),
  'hero',
);

// ---------------------------------------------------------------- tours
export type TourFilter = { category?: string; destination?: number; q?: string; sort?: string; featured?: boolean; limit?: number };

export const listTours = cached(async (f: TourFilter = {}) => {
  const where = [PUBLISHED.replace(/status/g, 't.status').replace(/publish_at/g, 't.publish_at')];
  const params: (string | number)[] = [];
  if (f.category) { where.push('t.category = ?'); params.push(f.category); }
  if (f.destination) { where.push('t.destination_id = ?'); params.push(f.destination); }
  if (f.featured) where.push('t.is_featured = 1');
  if (f.q) {
    where.push('(t.title_bn LIKE ? OR t.title_en LIKE ? OR t.location_bn LIKE ? OR t.location_en LIKE ? OR d.name_bn LIKE ? OR d.name_en LIKE ?)');
    const like = `%${f.q}%`;
    params.push(like, like, like, like, like, like);
  }
  const order = f.sort === 'price_asc' ? 't.price_from IS NULL, t.price_from ASC' : f.sort === 'price_desc' ? 't.price_from DESC' : 't.is_featured DESC, t.sort_order, t.id DESC';
  const limit = f.limit ? ` LIMIT ${Math.min(Math.max(1, Math.floor(f.limit)), 100)}` : '';
  return query<Row>(
    `SELECT t.id, t.slug, t.category, t.title_bn, t.title_en, t.summary_bn, t.summary_en, t.duration_bn, t.duration_en,
            t.location_bn, t.location_en, t.price_from, t.currency, t.price_note_bn, t.price_note_en, t.cover_image, t.is_featured,
            d.name_bn AS dest_bn, d.name_en AS dest_en, d.slug AS dest_slug
       FROM tours t LEFT JOIN destinations d ON d.id = t.destination_id
      WHERE ${where.join(' AND ')} ORDER BY ${order}${limit}`,
    params,
  );
}, 'tours');

export const getTour = cached(async (slug: string) => {
  return queryOne<Row>(
    `SELECT t.*, d.name_bn AS dest_bn, d.name_en AS dest_en, d.slug AS dest_slug
       FROM tours t LEFT JOIN destinations d ON d.id = t.destination_id
      WHERE t.slug = ? AND (t.status = 'published' OR (t.status = 'scheduled' AND t.publish_at <= NOW()))`,
    [slug],
  );
}, 'tour');

// ---------------------------------------------------------------- events
export const listEvents = cached(async (opts: { when?: 'upcoming' | 'past'; category?: string; limit?: number } = {}) => {
  const where = [PUBLISHED];
  const params: string[] = [];
  if (opts.category) { where.push('category = ?'); params.push(opts.category); }
  if (opts.when === 'upcoming') where.push('COALESCE(end_at, start_at) >= NOW()');
  if (opts.when === 'past') where.push('COALESCE(end_at, start_at) < NOW()');
  const order = opts.when === 'past' ? 'start_at DESC' : 'start_at ASC';
  const limit = opts.limit ? ` LIMIT ${Math.min(Math.max(1, Math.floor(opts.limit)), 100)}` : '';
  return query<Row>(
    `SELECT id, slug, category, title_bn, title_en, start_at, end_at, duration_bn, duration_en, location_bn, location_en,
            price_from, currency, cover_image, booking_open, (COALESCE(end_at, start_at) < NOW()) AS is_past
       FROM events WHERE ${where.join(' AND ')} ORDER BY ${order}${limit}`,
    params,
  );
}, 'events');

export const getEvent = cached(
  async (slug: string) =>
    queryOne<Row>(`SELECT *, (COALESCE(end_at, start_at) < NOW()) AS is_past FROM events WHERE slug = ? AND ${PUBLISHED}`, [slug]),
  'event',
);

// ---------------------------------------------------------------- visas
export const listVisas = cached(
  async (limit?: number) =>
    query<Row>(
      `SELECT id, slug, country_bn, country_en, title_bn, title_en, processing_time_bn, processing_time_en, fee, currency, fee_items, fee_note_bn, fee_note_en, cover_image, is_featured
         FROM visas WHERE ${PUBLISHED} ORDER BY is_featured DESC, sort_order, id${limit ? ` LIMIT ${Math.floor(limit)}` : ''}`,
    ),
  'visas',
);
export const getVisa = cached(async (slug: string) => queryOne<Row>(`SELECT * FROM visas WHERE slug = ? AND ${PUBLISHED}`, [slug]), 'visa');

// ---------------------------------------------------------------- properties
export const listProperties = cached(
  async (type?: 'resort' | 'houseboat', limit?: number) =>
    query<Row>(
      `SELECT id, slug, type, name_bn, name_en, location_bn, location_en, price_from, currency, price_note_bn, price_note_en,
              rooms, max_guests, cover_image, is_featured
         FROM properties WHERE ${PUBLISHED}${type ? ' AND type = ?' : ''} ORDER BY is_featured DESC, sort_order, id${limit ? ` LIMIT ${Math.floor(limit)}` : ''}`,
      type ? [type] : [],
    ),
  'properties',
);
export const getProperty = cached(
  async (type: string, slug: string) => queryOne<Row>(`SELECT * FROM properties WHERE type = ? AND slug = ? AND ${PUBLISHED}`, [type, slug]),
  'property',
);

// ---------------------------------------------------------------- destinations
export const listDestinations = cached(
  async (opts: { region?: string; featured?: boolean; limit?: number } = {}) => {
    const where = [PUBLISHED.replace(/status/g, 'd.status').replace(/publish_at/g, 'd.publish_at')];
    const params: string[] = [];
    if (opts.region) { where.push('d.region = ?'); params.push(opts.region); }
    if (opts.featured) where.push('d.is_featured = 1');
    return query<Row>(
      `SELECT d.id, d.slug, d.region, d.name_bn, d.name_en, d.summary_bn, d.summary_en, d.cover_image,
              (SELECT COUNT(*) FROM tours t WHERE t.destination_id = d.id AND t.status = 'published') AS tour_count
         FROM destinations d WHERE ${where.join(' AND ')} ORDER BY d.sort_order, d.id${opts.limit ? ` LIMIT ${Math.floor(opts.limit)}` : ''}`,
      params,
    );
  },
  'destinations',
);
export const getDestination = cached(
  async (slug: string) => queryOne<Row>(`SELECT * FROM destinations WHERE slug = ? AND ${PUBLISHED}`, [slug]),
  'destination',
);

// ---------------------------------------------------------------- blog
export const listPosts = cached(async (opts: { category?: string; limit?: number; excludeId?: number } = {}) => {
  const where = [PUBLISHED.replace(/status/g, 'p.status').replace(/publish_at/g, 'p.publish_at')];
  const params: (string | number)[] = [];
  if (opts.category) { where.push('c.slug = ?'); params.push(opts.category); }
  if (opts.excludeId) { where.push('p.id <> ?'); params.push(opts.excludeId); }
  return query<Row>(
    `SELECT p.id, p.slug, p.title_bn, p.title_en, p.excerpt_bn, p.excerpt_en, p.cover_image, p.author_name,
            COALESCE(p.published_at, p.publish_at, p.created_at) AS date, c.slug AS cat_slug, c.name_bn AS cat_bn, c.name_en AS cat_en
       FROM blog_posts p LEFT JOIN blog_categories c ON c.id = p.category_id
      WHERE ${where.join(' AND ')} ORDER BY date DESC${opts.limit ? ` LIMIT ${Math.floor(opts.limit)}` : ''}`,
    params,
  );
}, 'posts');
export const getPost = cached(
  async (slug: string) =>
    queryOne<Row>(
      `SELECT p.*, COALESCE(p.published_at, p.publish_at, p.created_at) AS date, c.slug AS cat_slug, c.name_bn AS cat_bn, c.name_en AS cat_en
         FROM blog_posts p LEFT JOIN blog_categories c ON c.id = p.category_id
        WHERE p.slug = ? AND (p.status = 'published' OR (p.status = 'scheduled' AND p.publish_at <= NOW()))`,
      [slug],
    ),
  'post',
);
export const listBlogCategories = cached(async () => query<Row>('SELECT * FROM blog_categories ORDER BY sort_order, id'), 'blog-cats');

// ---------------------------------------------------------------- misc
export const listTestimonials = cached(
  async () => query<Row>(`SELECT * FROM testimonials WHERE ${PUBLISHED} ORDER BY sort_order, id`),
  'testimonials',
);
export const listFaqs = cached(
  async (limit?: number) => query<Row>(`SELECT * FROM faqs WHERE ${PUBLISHED} ORDER BY sort_order, id${limit ? ` LIMIT ${Math.floor(limit)}` : ''}`),
  'faqs',
);
export const listGallery = cached(
  async (kind: 'photo' | 'reel', limit?: number) =>
    query<Row>(`SELECT * FROM gallery_items WHERE ${PUBLISHED} AND kind = ? ORDER BY sort_order, id${limit ? ` LIMIT ${Math.floor(limit)}` : ''}`, [kind]),
  'gallery',
);

export const findRedirect = cached(async (path: string) => {
  return queryOne<Row>('SELECT id, to_path, status_code FROM redirects WHERE is_active = 1 AND from_path = ?', [path]);
}, 'redirect');

/** Everything the sitemap needs, in one round of queries. */
export const sitemapEntries = cached(async () => {
  const [tours, events, visas, props, posts, dests] = await Promise.all([
    query<Row>(`SELECT slug, updated_at FROM tours WHERE ${PUBLISHED}`),
    query<Row>(`SELECT slug, updated_at FROM events WHERE ${PUBLISHED}`),
    query<Row>(`SELECT slug, updated_at FROM visas WHERE ${PUBLISHED}`),
    query<Row>(`SELECT slug, type, updated_at FROM properties WHERE ${PUBLISHED}`),
    query<Row>(`SELECT slug, updated_at FROM blog_posts WHERE ${PUBLISHED}`),
    query<Row>(`SELECT slug, updated_at FROM destinations WHERE ${PUBLISHED}`),
  ]);
  return { tours, events, visas, props, posts, dests };
}, 'sitemap');

// ---------------------------------------------------------------- offers & memories
/** Live offers: published, started and not ended (Bangladesh date passed in so the cache key changes daily). */
export const listOffers = cached(
  async (today: string, limit?: number) =>
    query<Row>(
      `SELECT * FROM offers WHERE ${PUBLISHED} AND (valid_from IS NULL OR valid_from <= ?) AND (valid_until IS NULL OR valid_until >= ?)
         AND (usage_limit IS NULL OR used_count < usage_limit)
       ORDER BY is_featured DESC, sort_order, id DESC${limit ? ` LIMIT ${Math.min(50, Math.floor(limit))}` : ''}`,
      [today, today],
    ).catch(() => [] as Row[]),
  'offers',
);

/** The newest live offer marked "show as popup" (ERP > Offers), or null. */
export const getPopupOffer = cached(
  async (today: string) =>
    queryOne<Row>(
      `SELECT * FROM offers WHERE ${PUBLISHED} AND show_popup = 1 AND (valid_from IS NULL OR valid_from <= ?) AND (valid_until IS NULL OR valid_until >= ?)
         AND (usage_limit IS NULL OR used_count < usage_limit)
       ORDER BY updated_at DESC, id DESC LIMIT 1`,
      [today, today],
    ).catch(() => null),
  'popup-offer',
);

/** Up to three highlighted things for the welcome popup: "Featured" tours, resorts/houseboats and coming events, mixed. */
export const popupPicks = cached(async (): Promise<(Row & { kind: 'tour' | 'property' | 'event' })[]> => {
  const [tours, props, events] = await Promise.all([listTours({ limit: 6 }), listProperties(undefined, 6), listEvents({ when: 'upcoming', limit: 2 })]);
  const lists = [
    tours.map((r) => ({ ...r, kind: 'tour' as const })), props.map((r) => ({ ...r, kind: 'property' as const })), events.map((r) => ({ ...r, kind: 'event' as const })),
  ];
  const mixed: (Row & { kind: 'tour' | 'property' | 'event' })[] = [];
  for (let i = 0; i < 6; i++) for (const l of lists) if (l[i]) mixed.push(l[i]);
  // Things the team marked as featured first; the rest only fill empty places.
  return [...mixed.filter((r) => Number(r.is_featured)), ...mixed.filter((r) => !Number(r.is_featured))].slice(0, 3);
}, 'popup-picks');

export const listMemories = cached(
  async (limit: number = 60) =>
    query<Row>(
      `SELECT id, name, location, trip, story, rating, media_json, social_url, is_featured, created_at FROM memories
        WHERE status = 'approved' ORDER BY is_featured DESC, sort_order, id DESC LIMIT ${Math.min(200, Math.max(1, Math.floor(Number(limit) || 60)))}`,
    ).catch(() => [] as Row[]),
  'memories',
);
