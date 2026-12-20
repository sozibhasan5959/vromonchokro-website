import 'server-only';
import { headers } from 'next/headers';

/** Client IP. Hostinger's proxy sets x-forwarded-for; take the first hop. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  // Hostinger CDN sets X-Real-IP and appends the visitor's address as the LAST X-Forwarded-For entry.
  // Earlier entries come from the visitor and can be forged, so they are never used (rate limits, blocks, login lockout).
  const real = h.get('x-real-ip')?.trim();
  if (real) return real.slice(0, 45);
  const fwd = h.get('x-forwarded-for');
  if (fwd) return (fwd.split(',').map((x) => x.trim()).filter(Boolean).at(-1) || '0.0.0.0').slice(0, 45);
  return '0.0.0.0';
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
  // The Host header can be forged: only our own domain (SITE_URL, with or without www) is accepted when SITE_URL is set.
  let site: URL | null = null;
  try { site = process.env.SITE_URL ? new URL(process.env.SITE_URL) : null; } catch { site = null; }
  if (site && host && host.replace(/^www\./, '').toLowerCase() !== site.host.replace(/^www\./, '').toLowerCase()) return site.origin;
  if (host && /^[a-z0-9.-]+(:\d+)?$/i.test(host)) {
    const proto = (h.get('x-forwarded-proto') || '').split(',')[0].trim() || (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
    return `${proto === 'http' ? 'http' : 'https'}://${host}`;
  }
  try { return new URL(process.env.SITE_URL || '').origin; } catch { return 'https://vromonchokro.com'; }
}
