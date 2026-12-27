import { revalidateTag } from 'next/cache';
import { execute, query, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { cleanText } from '@/lib/server/sanitize';
import { heroConfig, heroVideo } from '@/lib/hero';

const MEDIA = /^(\/(seed|uploads|brand)\/|https:\/\/)\S+$/;

/** Save the hero: background mode, video, texts and which texts show. */
export function PUT(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.use('homepage'));
    const body = await readJson(req);
    const cfg = heroConfig(body);
    const errors: Record<string, string> = {};
    if (cfg.video && !heroVideo(cfg.video)) errors.video = 'Use a YouTube link, a Cloudinary or .mp4/.webm link, or a video uploaded here. Facebook and Instagram videos cannot play as a background.';
    if (cfg.mode === 'video' && !cfg.video) errors.video = 'Add a video, or switch the background back to photos.';
    if (cfg.poster && !MEDIA.test(cfg.poster)) errors.poster = 'Invalid image';
    if (cfg.mode === 'photos') {
      const n = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM hero_slides WHERE status = 'published'");
      if (!Number(n?.n)) errors.mode = 'Turn on at least one photo first, or use a video.';
    }
    if (Object.keys(errors).length) throw new HttpError(422, 'Please fix the highlighted fields', errors);

    await execute('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)', ['hero', JSON.stringify(cfg)]);
    if (['heading_bn', 'heading_en', 'sub_bn', 'sub_en'].some((k) => k in body)) {
      const heading = cleanText(body.heading_bn, 255);
      if (!heading) throw new HttpError(422, 'Please fix the highlighted fields', { heading_bn: 'The Bangla headline is required (hide it with the eye icon instead).' });
      await execute("UPDATE home_sections SET heading_bn = ?, heading_en = ?, subheading_bn = ?, subheading_en = ? WHERE section_key = 'hero'",
        [heading, cleanText(body.heading_en, 255) || null, cleanText(body.sub_bn, 1000) || null, cleanText(body.sub_en, 1000) || null]);
    }
    revalidateTag('content');
    await logActivity(user.id, 'update', 'settings', 'hero');
    return json({ ok: true, config: cfg });
  });
}

/** Photo slides: add, show/hide, reorder, rename, delete. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.use('homepage'));
    const body = await readJson(req);
    const id = Number(body.id) || 0;
    const one = async () => {
      const r = await queryOne<{ id: number; sort_order: number; status: string }>('SELECT id, sort_order, status FROM hero_slides WHERE id = ?', [id]);
      if (!r) throw new HttpError(404, 'Photo not found');
      return r;
    };
    switch (body.action) {
      case 'add': {
        const images = (Array.isArray(body.images) ? body.images : []).map((s: unknown) => String(s || '')).filter((s: string) => MEDIA.test(s)).slice(0, 20);
        if (!images.length) throw new HttpError(422, 'Choose at least one image');
        const max = await queryOne<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM hero_slides');
        let order = Number(max?.m ?? -1);
        const tbn = cleanText(body.title_bn, 255) || 'ভ্রমণচক্র';
        const ten = cleanText(body.title_en, 255) || 'VromonChokro';
        for (const img of images) await execute("INSERT INTO hero_slides (title_bn, title_en, image, sort_order, status) VALUES (?, ?, ?, ?, 'published')", [tbn, ten, img, ++order]);
        break;
      }
      case 'toggle': {
        const r = await one();
        await execute('UPDATE hero_slides SET status = ?, publish_at = NULL WHERE id = ?', [r.status === 'published' ? 'draft' : 'published', id]);
        break;
      }
      case 'title': {
        await one();
        const tbn = cleanText(body.title_bn, 255);
        if (!tbn) throw new HttpError(422, 'Place name is required');
        await execute('UPDATE hero_slides SET title_bn = ?, title_en = ? WHERE id = ?', [tbn, cleanText(body.title_en, 255) || null, id]);
        break;
      }
      case 'move': {
        await one();
        const rows = await query<{ id: number }>('SELECT id FROM hero_slides ORDER BY sort_order, id');
        const ids = rows.map((r) => r.id);
        const i = ids.indexOf(id);
        const j = i + (body.dir === 'up' ? -1 : 1);
        if (j >= 0 && j < ids.length) [ids[i], ids[j]] = [ids[j], ids[i]];
        for (let k = 0; k < ids.length; k++) await execute('UPDATE hero_slides SET sort_order = ? WHERE id = ?', [k, ids[k]]);
        break;
      }
      case 'delete': {
        await one();
        await execute('DELETE FROM hero_slides WHERE id = ?', [id]);
        break;
      }
      default:
        throw new HttpError(422, 'Unknown action');
    }
    revalidateTag('content');
    await logActivity(user.id, 'update', 'hero_slides', String(id || 'new'), { action: body.action });
    const slides = await query('SELECT id, title_bn, title_en, image, status, sort_order FROM hero_slides ORDER BY sort_order, id');
    return json({ slides });
  });
}
