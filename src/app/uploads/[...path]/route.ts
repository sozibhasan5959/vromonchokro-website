import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { MIME_BY_EXT, safeUploadPath } from '@/lib/server/uploads';

// Serves files from UPLOAD_DIR. Only known extensions are served, with nosniff, so an uploaded
// file can never be interpreted as HTML or script. Files are streamed (never read whole into memory)
// and byte ranges are supported, which browsers (Safari especially) need to play and seek videos.
export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: parts } = await params;
  const rel = parts.map((p) => decodeURIComponent(p)).join('/');
  const mime = MIME_BY_EXT[path.extname(rel).toLowerCase()];
  const full = mime ? safeUploadPath(rel) : null;
  if (!full) return new Response('Not found', { status: 404 });
  try {
    const st = await stat(full);
    if (!st.isFile()) throw new Error('not a file');
    const headers: Record<string, string> = {
      'Content-Type': mime!,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
    };
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
    if (range && st.size > 0) {
      let start = range[1] ? Number(range[1]) : st.size - Number(range[2]);
      let end = range[1] && range[2] ? Number(range[2]) : st.size - 1;
      if (!range[1]) end = st.size - 1;
      start = Math.max(0, start); end = Math.min(st.size - 1, end);
      if (start > end || Number.isNaN(start)) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${st.size}` } });
      const stream = Readable.toWeb(createReadStream(full, { start, end })) as ReadableStream;
      return new Response(stream, { status: 206, headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': String(end - start + 1) } });
    }
    const stream = Readable.toWeb(createReadStream(full)) as ReadableStream;
    return new Response(stream, { headers: { ...headers, 'Content-Length': String(st.size) } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
