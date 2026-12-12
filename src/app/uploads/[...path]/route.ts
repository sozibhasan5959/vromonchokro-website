import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { MIME_BY_EXT, safeUploadPath } from '@/lib/server/uploads';

// Serves files from UPLOAD_DIR. Only known extensions are served, with nosniff, so an uploaded
// file can never be interpreted as HTML or script.
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: parts } = await params;
  const rel = parts.map((p) => decodeURIComponent(p)).join('/');
  const mime = MIME_BY_EXT[path.extname(rel).toLowerCase()];
  const full = mime ? safeUploadPath(rel) : null;
  if (!full) return new Response('Not found', { status: 404 });
  try {
    const st = await stat(full);
    if (!st.isFile()) throw new Error('not a file');
    const body = await readFile(full);
    return new Response(new Uint8Array(body), {
      headers: {
        'Content-Type': mime!,
        'Content-Length': String(st.size),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
