import { queryOne } from '@/lib/db';
import { VERIFY_FILE_RE } from '@/lib/site-verification';

export const dynamic = 'force-dynamic';

/** Serves /googleXXXX.html etc. (the middleware rewrites the root path here). */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const name = (await params).name;
  if (!VERIFY_FILE_RE.test(name)) return new Response('Not found', { status: 404 });
  const row = await queryOne<{ setting_value: string }>("SELECT setting_value FROM settings WHERE setting_key = 'verification_files'").catch(() => null);
  let files: { name: string; content: string }[] = [];
  try { files = JSON.parse(row?.setting_value || '[]'); } catch { /* none */ }
  const f = files.find((x) => x.name === name);
  if (!f) return new Response('Not found', { status: 404 });
  return new Response(f.content, {
    headers: { 'Content-Type': name.endsWith('.xml') ? 'text/xml; charset=utf-8' : 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
}
