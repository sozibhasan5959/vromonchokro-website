import { headers } from 'next/headers';
import { beatView, cleanPath, deviceOf, isBot, openView, sourceOf } from '@/lib/server/analytics';
import { getSessionUser } from '@/lib/server/auth';
import { rateLimit } from '@/lib/server/rate-limit';
import { clientIp, sameOrigin, userAgent } from '@/lib/server/request';

const none = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
const KEY = /^[a-z0-9]{16}$/;

/**
 * The visitor counter: { e: 'open' | 'beat' | 'end', k: view, v: visitor, p: path, r: referrer, u: campaign }.
 * Always answers 204, so a page never notices when something is not counted.
 */
export async function POST(req: Request) {
  try {
    if (!(await sameOrigin())) return none();
    const ip = await clientIp();
    // Many phones share one address on mobile networks, so the limit is wide: it only stops a script.
    if (!rateLimit(`seen:${ip}`, 1500, 60_000).ok) return none();
    const text = await req.text();
    if (text.length > 3000) return none();
    const b = JSON.parse(text) as Record<string, unknown>;
    const key = String(b.k || ''), visitor = String(b.v || '');
    if (!KEY.test(key)) return none();
    if (b.e === 'beat' || b.e === 'end') { await beatView(key, b.e === 'end'); return none(); }
    const ua = (await userAgent()) || '';
    if (b.e !== 'open' || !KEY.test(visitor) || isBot(ua)) return none();
    const page = cleanPath(String(b.p || ''));
    if (!page || !rateLimit(`seen-open:${ip}`, 400, 60_000).ok) return none();
    if (await getSessionUser().catch(() => null)) return none(); // the team looking at its own site is not a visitor
    const d = deviceOf(ua);
    await openView({ key, visitor, ...page, ...d, ip, source: sourceOf(String(b.r || ''), String(b.u || ''), (await headers()).get('host') || '', d.browser) });
  } catch (e) {
    if (!(e instanceof SyntaxError)) console.error('seen', (e as Error).message);
  }
  return none();
}
