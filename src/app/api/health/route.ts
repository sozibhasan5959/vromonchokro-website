import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

// Deployment check. Reports only error codes and row counts, never credentials or hostnames.
export async function GET() {
  const env = {
    DB_HOST: !!process.env.DB_HOST,
    DB_USER: !!process.env.DB_USER,
    DB_PASSWORD: !!process.env.DB_PASSWORD,
    DB_NAME: !!process.env.DB_NAME,
    SITE_URL: !!process.env.SITE_URL,
    PAYMENT_ENCRYPTION_KEY: !!process.env.PAYMENT_ENCRYPTION_KEY,
    GOOGLE_SERVICE_ACCOUNT_JSON: !!process.env.GOOGLE_SERVICE_ACCOUNT_JSON,
  };
  try {
    const [{ n: settings }] = await query<{ n: number }>('SELECT COUNT(*) n FROM settings');
    const [{ n: tours }] = await query<{ n: number }>('SELECT COUNT(*) n FROM tours');
    const [{ n: menu }] = await query<{ n: number }>('SELECT COUNT(*) n FROM menu_items');
    // Per-table probe: a missing table or column shows up here by name.
    const tables = ['hero_slides', 'home_sections', 'destinations', 'tours', 'events', 'visas', 'properties', 'gallery_items', 'testimonials', 'faqs', 'blog_posts', 'pages', 'page_seo', 'redirects', 'users'];
    const probe: Record<string, number | string> = {};
    for (const t of tables) {
      try {
        const [{ n }] = await query<{ n: number }>(`SELECT COUNT(*) n FROM \`${t}\``);
        probe[t] = n;
      } catch (e) {
        probe[t] = (e as { code?: string }).code || 'ERROR';
      }
    }
    return NextResponse.json({ ok: true, env, rows: { settings, tours, menu }, probe }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    const err = e as { code?: string; errno?: number };
    return NextResponse.json({ ok: false, env, dbError: err.code || 'UNKNOWN', errno: err.errno ?? null }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
