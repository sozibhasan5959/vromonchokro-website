import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, confirmPassword } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { clearKinds, countKinds, KINDS, PICKABLE } from '@/lib/server/cleanup';

const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);

/** GET ?to=: how much of each kind there is up to that day. */
export function GET(req: Request) {
  return handle(async () => {
    await adminGuard(req, can.deleteBookings);
    return json(await countKinds(day(new URL(req.url).searchParams.get('to'))));
  });
}

/**
 * POST { type, ids, password }: the ticked rows of one list.
 * POST { clear: [kinds], to, restart, word: 'DELETE', password }: everything of these kinds (up to a day).
 */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.deleteBookings);
    const b = await readJson(req);
    const all = Array.isArray(b.clear);
    const keys = all ? KINDS.filter((k) => b.clear.includes(k.key)).map((k) => k.key) : [];
    const ids: number[] = all || !Array.isArray(b.ids) ? [] : [...new Set<number>(b.ids.map(Number))].filter((n) => Number.isInteger(n) && n > 0).slice(0, 200);
    if (all ? !keys.length : !PICKABLE[b.type] || !ids.length) throw new HttpError(422, 'Choose what to delete.');
    if (all && b.word !== 'DELETE') throw new HttpError(422, 'Type DELETE to confirm.');
    if (all && b.to && !day(b.to)) throw new HttpError(422, 'Pick a valid day.');
    const check = await confirmPassword(user.id, String(b.password || ''));
    if (check === 'blocked') throw new HttpError(429, 'Too many wrong passwords. Try again in 15 minutes.');
    if (check === 'wrong') throw new HttpError(403, 'Wrong password. Nothing was deleted.');
    if (all) return json({ ok: true, ...(await clearKinds(keys, day(b.to), b.restart === true, user.id)) });
    let deleted = 0;
    for (const id of ids) if (await PICKABLE[b.type](id, user.id)) deleted++;
    return json({ ok: true, deleted });
  });
}
