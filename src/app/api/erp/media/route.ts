import { query } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { saveUpload } from '@/lib/server/media';

export function GET(req: Request) {
  return handle(async () => {
    await adminGuard(req, can.manageContent);
    const u = new URL(req.url);
    const q = (u.searchParams.get('q') || '').slice(0, 100);
    const page = Math.max(1, Number(u.searchParams.get('page')) || 1);
    const kind = u.searchParams.get('kind');
    const conds: string[] = [];
    const params: string[] = [];
    if (q) { conds.push('(original_name LIKE ? OR alt_bn LIKE ? OR alt_en LIKE ? OR folder LIKE ?)'); params.push(...Array(4).fill(`%${q}%`)); }
    if (kind === 'video') conds.push("mime LIKE 'video/%'");
    if (kind === 'image') conds.push("mime LIKE 'image/%'");
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const [{ n }] = await query<{ n: number }>(`SELECT COUNT(*) AS n FROM media ${where}`, params);
    const rows = await query(`SELECT * FROM media ${where} ORDER BY id DESC LIMIT 48 OFFSET ${(page - 1) * 48}`, params);
    return json({ rows, total: Number(n), page, pages: Math.max(1, Math.ceil(Number(n) / 48)) });
  });
}

export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageContent);
    const form = await req.formData().catch(() => null);
    if (!form) throw new HttpError(400, 'Expected a file upload');
    const files = form.getAll('file').filter((f): f is File => typeof f === 'object');
    if (!files.length) throw new HttpError(400, 'No file received');
    if (files.length > 20) throw new HttpError(400, 'Upload at most 20 files at once');
    const out = [];
    for (const file of files) {
      out.push(await saveUpload(file, { alt_bn: String(form.get('alt_bn') || ''), alt_en: String(form.get('alt_en') || ''), folder: String(form.get('folder') || ''), userId: user.id }));
    }
    await logActivity(user.id, 'upload', 'media', out.map((o) => o.id).join(','));
    return json({ items: out }, 201);
  });
}
