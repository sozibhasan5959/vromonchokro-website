import { revalidateTag } from 'next/cache';
import { execute } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { DICTIONARIES } from '@/lib/dictionary';
import { PART_LINES } from '@/lib/site-parts';
import { cleanText } from '@/lib/server/sanitize';

/** Save interface-text overrides. Only keys that exist in the dictionary and differ from the default are stored. */
export function PUT(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.use('customize'));
    const b = await readJson(req);
    const out: { bn: Record<string, string>; en: Record<string, string> } = { bn: {}, en: {} };
    for (const lang of ['bn', 'en'] as const) {
      const src = b[lang];
      if (src && typeof src !== 'object') throw new HttpError(422, 'Invalid data');
      const base: Record<string, string> = { ...(DICTIONARIES[lang] as Record<string, string>), ...PART_LINES[lang] };
      for (const [k, v] of Object.entries(src || {})) {
        if (!Object.hasOwn(base, k) || typeof v !== 'string') continue;
        const clean = cleanText(v, 600);
        if (clean && clean !== base[k]) out[lang][k] = clean;
      }
    }
    await execute('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)', ['ui_text', JSON.stringify(out)]);
    revalidateTag('content');
    await logActivity(user.id, 'update', 'settings', 'ui_text', { bn: Object.keys(out.bn).length, en: Object.keys(out.en).length });
    return json({ ok: true });
  });
}
