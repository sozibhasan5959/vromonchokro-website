import { execute } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { cleanText } from '@/lib/server/sanitize';
import { parseVideo } from '@/lib/video';

const IMG = /\.(jpe?g|png|webp|avif|gif|svg)(\?|$)/i;

/**
 * Adds a file that lives elsewhere (Cloudinary upload result, or any https image/video link) to the
 * media library, so it can be picked like a normal upload. Nothing is stored on this server.
 */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageContent);
    const b = await readJson(req);
    const url = String(b.url || '').trim();
    if (!/^https:\/\/[^\s<>"']{4,490}$/.test(url)) throw new HttpError(422, 'Paste a full https:// link');
    const cloud = /^https:\/\/res\.cloudinary\.com\//.test(url);
    const isVideo = b.kind === 'video' || /\/video\/upload\//.test(url) || Boolean(parseVideo(url));
    const isImage = !isVideo && (b.kind === 'image' || /\/image\/upload\//.test(url) || IMG.test(url));
    if (!isVideo && !isImage) throw new HttpError(422, 'This does not look like an image or video link. Image links usually end in .jpg, .png or .webp; videos can be YouTube, Facebook, Instagram, TikTok, Cloudinary or .mp4 links.');
    const name = cleanText(b.name, 255) || decodeURIComponent(url.split('?')[0].split('/').pop() || 'link').slice(0, 255);
    const mime = isVideo ? (cloud || /\.(mp4|m4v)(\?|$)/i.test(url) ? 'video/mp4' : 'video/link') : 'image/link';
    const res = await execute(
      'INSERT INTO media (file_name, original_name, path, storage, mime, size_bytes, width, height, folder, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [name.slice(0, 255), name, url, cloud ? 'cloudinary' : 'link', mime, Math.max(0, Math.floor(Number(b.bytes) || 0)),
        Number(b.width) > 0 ? Math.floor(Number(b.width)) : null, Number(b.height) > 0 ? Math.floor(Number(b.height)) : null,
        isVideo ? 'videos' : cleanText(b.folder, 100) || 'general', user.id],
    );
    await logActivity(user.id, 'link', 'media', String(res.insertId), { url });
    return json({ item: { id: res.insertId, path: url, mime } }, 201);
  });
}
