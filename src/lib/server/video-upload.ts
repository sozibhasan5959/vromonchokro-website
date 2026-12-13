import 'server-only';
import crypto from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, open, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { execute } from '../db';
import { HttpError } from './api';
import { cleanText } from './sanitize';
import { safeUploadPath, sniffVideo } from './uploads';

function target(originalName: string, ext: string, folder: string) {
  const now = new Date();
  const dir = `${folder === 'memories' ? 'memories/' : ''}${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
  const base = cleanText(path.parse(originalName || 'video').name, 60).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video';
  const fileName = `${base}-${crypto.randomBytes(5).toString('hex')}${ext}`;
  const rel = `${dir}/${fileName}`;
  const full = safeUploadPath(rel);
  if (!full) throw new HttpError(400, 'Invalid file name');
  return { fileName, rel, full };
}

/**
 * Streams a video from the request body to disk without holding it in memory, stopping as soon as it
 * passes the size limit, then checks the file really is MP4/MOV/WebM before keeping it.
 */
export async function saveVideoStream(body: ReadableStream<Uint8Array> | null, opts: { name: string; maxBytes: number; folder: string; userId: number | null; register?: boolean }) {
  if (!body) throw new HttpError(400, 'No file received');
  const tmp = safeUploadPath(`.tmp/${crypto.randomBytes(12).toString('hex')}`);
  if (!tmp) throw new HttpError(500, 'Upload folder unavailable');
  await mkdir(path.dirname(tmp), { recursive: true });
  const out = createWriteStream(tmp, { flags: 'wx' });
  let size = 0;
  const reader = body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > opts.maxBytes) throw new HttpError(413, `The video is larger than ${Math.round(opts.maxBytes / 1048576)} MB. Upload it to YouTube or Cloudinary and paste the link instead.`);
      if (!out.write(value)) await new Promise<void>((r) => out.once('drain', () => r()));
    }
    await new Promise<void>((res, rej) => out.end((e?: Error | null) => (e ? rej(e) : res())));
  } catch (e) {
    reader.cancel().catch(() => {});
    out.destroy();
    await unlink(tmp).catch(() => {});
    throw e;
  }
  const head = Buffer.alloc(16);
  const fh = await open(tmp, 'r');
  await fh.read(head, 0, 16, 0).finally(() => fh.close());
  const type = sniffVideo(head);
  if (!type || size < 1024) { await unlink(tmp).catch(() => {}); throw new HttpError(415, 'Only MP4, MOV or WebM videos are allowed'); }
  const t = target(opts.name, type.ext, opts.folder);
  await mkdir(path.dirname(t.full), { recursive: true });
  await rename(tmp, t.full);
  const publicPath = `/uploads/${t.rel}`;
  let id: number | null = null;
  if (opts.register !== false) {
    const res = await execute(
      "INSERT INTO media (file_name, original_name, path, storage, mime, size_bytes, folder, uploaded_by) VALUES (?, ?, ?, 'local', ?, ?, ?, ?)",
      [t.fileName, cleanText(opts.name, 255), publicPath, type.mime, size, cleanText(opts.folder, 100) || 'videos', opts.userId],
    ).catch(async (e) => { await unlink(t.full).catch(() => {}); throw e; });
    id = res.insertId;
  }
  return { id, path: publicPath, mime: type.mime, size_bytes: size };
}

/** Same checks for a video that arrived inside a multipart form (guest memories, small files). */
export async function saveVideoFile(file: File, opts: { maxBytes: number; folder: string }) {
  if (file.size > opts.maxBytes) throw new HttpError(413, `Video larger than ${Math.round(opts.maxBytes / 1048576)} MB`);
  return saveVideoStream(file.stream(), { name: file.name, maxBytes: opts.maxBytes, folder: opts.folder, userId: null, register: false });
}
