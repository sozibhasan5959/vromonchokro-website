import 'server-only';
import crypto from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { HttpError } from './api';
import { safeUploadPath, sniffType } from './uploads';
import { removeUploadFile } from './media';
import { parseJson } from '../i18n';

/** Guest photo: re-encoded to WebP (max 1600px, EXIF/GPS removed) under uploads/memories/YYYY/MM. */
export async function saveGuestImage(file: File) {
  if (file.size > 10 * 1048576) throw new HttpError(413, 'photoTooLarge');
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniffType(buf);
  if (!type || !['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(type.mime)) throw new HttpError(415, 'photoType');
  let out: Buffer;
  try {
    const sharp = (await import('sharp')).default;
    out = await sharp(buf, { limitInputPixels: 80_000_000 }).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  } catch {
    throw new HttpError(415, 'photoType');
  }
  const now = new Date();
  const rel = `memories/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/m-${crypto.randomBytes(8).toString('hex')}.webp`;
  const full = safeUploadPath(rel);
  if (!full) throw new HttpError(500, 'serverError');
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, out, { flag: 'wx' });
  return `/uploads/${rel}`;
}

/** Deletes a memory's own uploaded files (external links are left alone). */
export async function removeMemoryFiles(mediaJson: unknown) {
  for (const m of parseJson<{ url: string }[]>(mediaJson, [])) {
    if (typeof m?.url === 'string' && m.url.startsWith('/uploads/memories/')) await removeUploadFile(m.url);
  }
}

export async function cleanupPaths(paths: string[]) {
  for (const p of paths) {
    const full = p.startsWith('/uploads/') ? safeUploadPath(p.slice(9)) : null;
    if (full) await unlink(full).catch(() => {});
  }
}
