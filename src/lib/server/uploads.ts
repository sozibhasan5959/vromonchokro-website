import 'server-only';
import path from 'node:path';

/** Upload root on disk. Must be outside the build output so files survive redeploys. */
export function uploadRoot() {
  return path.resolve(process.cwd(), process.env.UPLOAD_DIR || './storage/uploads');
}

/** Resolve a relative upload path, refusing anything that escapes the upload root. */
export function safeUploadPath(rel: string): string | null {
  const root = uploadRoot();
  const full = path.resolve(root, rel);
  return full.startsWith(root + path.sep) ? full : null;
}

export const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.pdf': 'application/pdf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
};

/** Identify a file by its magic bytes; never trust the client's declared type or extension. */
export function sniffType(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: '.jpg' };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: '.png' };
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return { mime: 'image/webp', ext: '.webp' };
  if (buf.toString('ascii', 4, 12) === 'ftypavif') return { mime: 'image/avif', ext: '.avif' };
  if (buf.toString('ascii', 0, 4) === 'GIF8') return { mime: 'image/gif', ext: '.gif' };
  if (buf.toString('ascii', 0, 5) === '%PDF-') return { mime: 'application/pdf', ext: '.pdf' };
  return null;
}

/** Video containers we accept: MP4 / MOV (ISO-BMFF 'ftyp' box) and WebM (EBML header). */
export function sniffVideo(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length < 12) return null;
  if (buf.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buf.toString('ascii', 8, 12);
    if (brand.startsWith('avif') || brand.startsWith('heic') || brand.startsWith('mif1')) return null;
    return brand === 'qt  ' ? { mime: 'video/quicktime', ext: '.mov' } : { mime: 'video/mp4', ext: '.mp4' };
  }
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return { mime: 'video/webm', ext: '.webm' };
  return null;
}
