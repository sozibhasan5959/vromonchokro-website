import 'server-only';
import crypto from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { execute, query } from '../db';
import { HttpError } from './api';
import { cleanText } from './sanitize';
import { safeUploadPath, sniffType, uploadRoot } from './uploads';

const maxBytes = () => Math.max(1, Number(process.env.UPLOAD_MAX_MB || 25)) * 1024 * 1024;

export async function saveUpload(file: File, opts: { alt_bn?: string; alt_en?: string; folder?: string; userId: number }) {
  if (!file || typeof file.arrayBuffer !== 'function') throw new HttpError(400, 'No file received');
  if (file.size > maxBytes()) throw new HttpError(413, `File is larger than ${process.env.UPLOAD_MAX_MB || 25} MB`);
  let buf: Buffer = Buffer.from(await file.arrayBuffer());
  const type = sniffType(buf);
  if (!type) throw new HttpError(415, 'Only JPG, PNG, WebP, AVIF, GIF or PDF files are allowed');

  let { mime, ext } = type;
  let width: number | null = null;
  let height: number | null = null;

  // Re-encode raster images: strips EXIF/GPS metadata, caps dimensions and converts to WebP.
  // GIF (may be animated) and PDF are stored as uploaded.
  if (['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(mime)) {
    try {
      const sharp = (await import('sharp')).default;
      const out = await sharp(buf, { limitInputPixels: 80_000_000 }).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
      buf = out.data; width = out.info.width; height = out.info.height; mime = 'image/webp'; ext = '.webp';
    } catch {
      throw new HttpError(415, 'This image could not be processed. Try exporting it again as JPG or PNG.');
    }
  }

  const now = new Date();
  const dir = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
  const base = cleanText(path.parse(file.name || 'file').name, 60).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'file';
  const fileName = `${base}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  const rel = `${dir}/${fileName}`;
  const full = safeUploadPath(rel);
  if (!full) throw new HttpError(400, 'Invalid file name');
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, buf, { flag: 'wx' });

  const publicPath = `/uploads/${rel}`;
  const res = await execute(
    'INSERT INTO media (file_name, original_name, path, mime, size_bytes, width, height, alt_bn, alt_en, folder, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [fileName, cleanText(file.name, 255), publicPath, mime, buf.length, width, height, cleanText(opts.alt_bn, 255) || null, cleanText(opts.alt_en, 255) || null, cleanText(opts.folder, 100) || 'general', opts.userId],
  ).catch(async (e) => { await unlink(full).catch(() => {}); throw e; });
  return { id: res.insertId, path: publicPath, mime, width, height, size_bytes: buf.length };
}

const USAGE: [string, string[]][] = [
  ['tours', ['cover_image', 'gallery', 'og_image', 'content_bn', 'content_en']],
  ['events', ['cover_image', 'gallery', 'og_image', 'content_bn', 'content_en']],
  ['properties', ['cover_image', 'gallery', 'og_image', 'content_bn', 'content_en']],
  ['visas', ['cover_image', 'og_image', 'content_bn', 'content_en']],
  ['destinations', ['cover_image', 'og_image']],
  ['blog_posts', ['cover_image', 'og_image', 'content_bn', 'content_en']],
  ['hero_slides', ['image']],
  ['gallery_items', ['image', 'video_url']],
  ['offers', ['image']],
  ['memories', ['media_json']],
  ['testimonials', ['photo']],
  ['home_sections', ['image', 'media_url']],
  ['pages', ['content_bn', 'content_en']],
  ['settings', ['setting_value']],
];

export async function findUsage(publicPath: string) {
  const hits: string[] = [];
  for (const [table, cols] of USAGE) {
    const rows = await query<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE ${cols.map((c) => `${c} LIKE ?`).join(' OR ')}`, cols.map(() => `%${publicPath}%`)).catch(() => [{ n: 0 }]);
    if (Number(rows[0].n)) hits.push(`${table} (${rows[0].n})`);
  }
  return hits;
}

export async function removeUploadFile(publicPath: string) {
  if (!publicPath.startsWith('/uploads/')) return;
  const full = safeUploadPath(publicPath.slice('/uploads/'.length));
  if (full) await unlink(full).catch(() => {});
}

export { uploadRoot };
