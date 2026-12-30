import { revalidateTag } from 'next/cache';
import { execute } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { cleanText } from '@/lib/server/sanitize';

/** Optional 1–5 star rating; anything else means no rating. */
const starRating = (v: unknown) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null; };
const ok = (u: string) => /^\/(uploads|seed)\/[^\s<>"']+$/.test(u) || /^https:\/\/[^\s<>"']+$/.test(u);

/** Staff add a memory themselves (e.g. a guest's Facebook reel), published straight away. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.use('memories'));
    const b = await readJson(req);
    const name = cleanText(b.name, 120);
    if (name.length < 2) throw new HttpError(422, 'Enter the guest name', { name: 'Required' });
    const media = (Array.isArray(b.media) ? b.media : []).filter((m: any) => m && ok(String(m.url)) && ['image', 'video'].includes(m.type)).slice(0, 12)
      .map((m: any) => ({ type: m.type, url: String(m.url) }));
    const social = String(b.social_url || '').trim();
    if (social && !/^https:\/\/[^\s<>"']{4,490}$/.test(social)) throw new HttpError(422, 'Invalid link', { social_url: 'Paste a full https:// link' });
    // Words alone are a review; without words it needs a photo, a video or a post.
    if (!media.length && !social && cleanText(b.story, 2000).length < 10) throw new HttpError(422, 'Write the review, or add a photo, a video or a post link', { story: 'Required' });
    const res = await execute(
      "INSERT INTO memories (name, location, trip, story, rating, media_json, social_url, status, is_featured, source, reviewed_by, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'approved', ?, 'staff', ?, NOW())",
      [name, cleanText(b.location, 120) || null, cleanText(b.trip, 160) || null, cleanText(b.story, 2000) || null, starRating(b.rating), media.length ? JSON.stringify(media) : null, social || null, b.is_featured ? 1 : 0, user.id],
    );
    revalidateTag('content');
    await logActivity(user.id, 'create', 'memory', String(res.insertId));
    return json({ id: res.insertId }, 201);
  });
}
