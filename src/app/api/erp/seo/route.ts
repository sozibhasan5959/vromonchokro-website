import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { VERIFY_FILE_RE } from '@/lib/site-verification';

type VFile = { name: string; content: string; added_at: string };

async function load(): Promise<VFile[]> {
  const row = await queryOne<{ setting_value: string }>("SELECT setting_value FROM settings WHERE setting_key = 'verification_files'");
  try { return JSON.parse(row?.setting_value || '[]'); } catch { return []; }
}
const save = (files: VFile[]) => execute("INSERT INTO settings (setting_key, setting_value) VALUES ('verification_files', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)", [JSON.stringify(files)]);

/** Upload a search-engine verification file (e.g. google1234abcd.html from Search Console). */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageSettings);
    const b = await readJson(req);
    const name = String(b.name || '').trim().split(/[\\/]/).pop() || '';
    const content = String(b.content || '');
    if (!VERIFY_FILE_RE.test(name)) throw new HttpError(422, 'This does not look like a verification file. Upload the exact file Google Search Console (google….html), Bing (BingSiteAuth.xml), Yandex or Pinterest gave you, without renaming it.');
    if (!content.trim() || content.length > 4000) throw new HttpError(422, 'The file is empty or too large.');
    if (/<script|javascript:|on\w+=/i.test(content)) throw new HttpError(422, 'Verification files must not contain scripts.');
    if (name.startsWith('google') && !content.includes('google-site-verification')) throw new HttpError(422, 'This Google file does not contain "google-site-verification". Download it again from Search Console.');
    const files = (await load()).filter((f) => f.name !== name);
    files.push({ name, content: content.slice(0, 4000), added_at: new Date().toISOString() });
    await save(files.slice(-20));
    await logActivity(user.id, 'upload', 'verification_file', name);
    return json({ ok: true, url: `/${name}` });
  });
}

export function DELETE(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageSettings);
    const name = new URL(req.url).searchParams.get('name') || '';
    await save((await load()).filter((f) => f.name !== name));
    await logActivity(user.id, 'delete', 'verification_file', name);
    return json({ ok: true });
  });
}
