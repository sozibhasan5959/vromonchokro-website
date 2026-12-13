import 'server-only';
import { headers } from 'next/headers';

/** Client IP. Hostinger's proxy sets x-forwarded-for; take the first hop. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim().slice(0, 45);
  return (h.get('x-real-ip') || '0.0.0.0').slice(0, 45);
}

export async function userAgent(): Promise<string> {
  return ((await headers()).get('user-agent') || '').slice(0, 255);
}

/** Rejects cross-site form posts: Origin (or Referer) must match this site. */
export async function sameOrigin(): Promise<boolean> {
  const h = await headers();
  const origin = h.get('origin') || h.get('referer');
  if (!origin) return false;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const host = h.get('x-forwarded-host') || h.get('host');
  if (host && originHost === host) return true;
  const site = process.env.SITE_URL;
  if (site) {
    try {
      if (new URL(site).host === originHost) return true;
    } catch {
      /* ignore */
    }
  }
  return false;
}

/** Origin the visitor is actually using (for payment callback URLs). Falls back to SITE_URL. */
export async function publicOrigin(): Promise<string> {
  const h = await headers();
  const host = (h.get('x-forwarded-host') || h.get('host') || '').split(',')[0].trim();
  if (host && /^[a-z0-9.-]+(:\d+)?$/i.test(host)) {
    const proto = (h.get('x-forwarded-proto') || '').split(',')[0].trim() || (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
    return `${proto === 'http' ? 'http' : 'https'}://${host}`;
  }
  try { return new URL(process.env.SITE_URL || '').origin; } catch { return 'https://vromonchokro.com'; }
}
