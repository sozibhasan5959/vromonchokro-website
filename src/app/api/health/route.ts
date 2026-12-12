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
  };
  try {
    const [{ n: settings }] = await query<{ n: number }>('SELECT COUNT(*) n FROM settings');
    const [{ n: tours }] = await query<{ n: number }>('SELECT COUNT(*) n FROM tours');
    const [{ n: menu }] = await query<{ n: number }>('SELECT COUNT(*) n FROM menu_items');
    return NextResponse.json({ ok: true, env, rows: { settings, tours, menu } }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    const err = e as { code?: string; errno?: number };
    return NextResponse.json({ ok: false, env, dbError: err.code || 'UNKNOWN', errno: err.errno ?? null }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
