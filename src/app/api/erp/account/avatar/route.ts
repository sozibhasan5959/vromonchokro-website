import crypto from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import { safeUploadPath, sniffType } from '@/lib/server/uploads';

/** Own profile photo: cropped to a 400px square WebP under uploads/avatars. Replaces the previous one. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.team);
    const file = (await req.formData().catch(() => null))?.get('file');
    if (!(file instanceof File)) throw new HttpError(422, 'Choose a photo.');
    if (file.size > 8 * 1048576) throw new HttpError(413, 'Photo is larger than 8 MB.');
    const buf = Buffer.from(await file.arrayBuffer());
    const type = sniffType(buf);
    if (!type || !['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(type.mime)) throw new HttpError(415, 'Use a JPG, PNG or WebP photo.');
    const sharp = (await import('sharp')).default;
    const out = await sharp(buf, { limitInputPixels: 80_000_000 }).rotate().resize(400, 400, { fit: 'cover', position: 'attention' }).webp({ quality: 82 }).toBuffer()
      .catch(() => { throw new HttpError(415, 'This photo could not be read.'); });
    const rel = `avatars/u${user.id}-${crypto.randomBytes(6).toString('hex')}.webp`;
    const full = safeUploadPath(rel);
    if (!full) throw new HttpError(500, 'Upload folder is not available');
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, out, { flag: 'wx' });
    const old = await queryOne<{ avatar: string | null }>('SELECT avatar FROM users WHERE id = ?', [user.id]);
    await execute('UPDATE users SET avatar = ? WHERE id = ?', [`/uploads/${rel}`, user.id]);
    if (old?.avatar?.startsWith('/uploads/avatars/')) {
      const prev = safeUploadPath(old.avatar.slice(9));
      if (prev) await unlink(prev).catch(() => {});
    }
    return json({ ok: true, avatar: `/uploads/${rel}` });
  });
}
