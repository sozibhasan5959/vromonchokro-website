import { execute } from '@/lib/db';
import { handle, HttpError, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { cleanText } from '@/lib/server/sanitize';
import { getSettings } from '@/lib/repos/content';
import { cleanupPaths, saveGuestImage } from '@/lib/server/memories';
import { saveVideoFile } from '@/lib/server/video-upload';
import { looksLikeBot } from '@/lib/validation';

export const runtime = 'nodejs';

const SOCIAL = /^https:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.watch|fb\.com|instagram\.com|tiktok\.com|youtube\.com|youtu\.be)\/[^\s<>"']{1,480}$/i;

/** Guest memory submission: photos, one short video and/or a social post link. Saved as pending for staff review. */
export function POST(req: Request) {
  return handle(async () => {
    const ip = await publicFormGuard('memory', 4, 60 * 60_000);
    const m = (await getSettings()).media || {};
    if (m.memories_enabled === false) throw new HttpError(403, 'closed');
    const maxPhotos = Math.min(12, Math.max(1, Number(m.memories_max_photos) || 6));
    const videoMb = Math.min(100, Math.max(0, m.memories_video_mb === undefined || m.memories_video_mb === '' ? 50 : Number(m.memories_video_mb)));
    const declared = Number(req.headers.get('content-length') || 0);
    if (declared > (maxPhotos * 10 + videoMb + 2) * 1048576) throw new HttpError(413, 'tooLarge');
    const form = await req.formData().catch(() => null);
    if (!form) throw new HttpError(400, 'formError');
    const f = (k: string) => String(form.get(k) ?? '').trim();
    if (looksLikeBot({ website: f('website'), t: Number(f('t')) || undefined })) return json({ ok: true });

    const fields: Record<string, string> = {};
    const name = cleanText(f('name'), 120);
    const phone = f('phone').replace(/[\s-]/g, '');
    const email = f('email').toLowerCase();
    const social = f('social_url');
    if (name.length < 2) fields.name = 'required';
    if (phone && !/^(\+?88)?01[3-9]\d{8}$/.test(phone)) fields.phone = 'invalidPhone';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fields.email = 'invalidEmail';
    if (social && !SOCIAL.test(social)) fields.social_url = 'invalidLink';
    if (f('consent') !== '1') fields.consent = 'required';
    const files = form.getAll('files').filter((x): x is File => typeof x === 'object' && x.size > 0);
    const images = files.filter((x) => !(/^video\//.test(x.type) || /\.(mp4|mov|m4v|webm)$/i.test(x.name)));
    const videos = files.filter((x) => !images.includes(x));
    if (images.length > maxPhotos) fields.files = 'tooManyPhotos';
    if (videos.length > 1 || (videos.length && !videoMb)) fields.files = 'oneVideo';
    // "Write a review" sends words and stars only; a shared memory needs a photo, a video or a link.
    const review = f('kind') === 'review';
    if (review) {
      if (files.length || social) fields.files = 'fileType';
      if (cleanText(f('story'), 2000).length < 10) fields.story = 'reviewNeedStory';
      if (!ratingOf(f('rating'))) fields.rating = 'reviewNeedRating';
    } else if (!files.length && !social) fields.files = 'memoryNeedMedia';
    if (Object.keys(fields).length) return json({ error: 'formError', fields }, 422);

    const saved: string[] = [];
    try {
      const media: { type: 'image' | 'video'; url: string }[] = [];
      for (const img of images) { const url = await saveGuestImage(img); saved.push(url); media.push({ type: 'image', url }); }
      for (const v of videos) { const r = await saveVideoFile(v, { maxBytes: videoMb * 1048576, folder: 'memories' }); saved.push(r.path); media.push({ type: 'video', url: r.path }); }
      await execute(
        'INSERT INTO memories (name, phone, email, location, trip, story, rating, media_json, social_url, status, source, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, \'pending\', \'guest\', ?)',
        [name, phone || null, email || null, cleanText(f('location'), 120) || null, cleanText(f('trip'), 160) || null, cleanText(f('story'), 2000) || null, ratingOf(f('rating')),
          media.length ? JSON.stringify(media) : null, social || null, ip],
      );
    } catch (e) {
      await cleanupPaths(saved);
      if (e instanceof HttpError && [413, 415].includes(e.status)) return json({ error: 'formError', fields: { files: e.status === 413 ? 'fileTooLarge' : 'fileType' } }, 422);
      throw e;
    }
    return json({ ok: true }, 201);
  });
}

/** Optional 1–5 star rating; anything else is stored as no rating. */
function ratingOf(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}
