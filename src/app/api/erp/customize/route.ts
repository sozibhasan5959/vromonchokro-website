import { revalidateTag } from 'next/cache';
import { execute } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { cleanText } from '@/lib/server/sanitize';
import { customizeConfig, whiteContrast } from '@/lib/theme';

/** Site colours and header buttons (ERP > Customize). */
export function PUT(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.use('customize'));
    const body = await readJson(req);
    for (const k of ['book_label_bn', 'book_label_en', 'track_label_bn', 'track_label_en']) body[k] = cleanText(body[k], 40);
    body.theme_chosen = true; // a theme picked here is kept as chosen (also the old green one)
    const cfg = customizeConfig(body);
    const errors: Record<string, string> = {};
    if (body.theme === 'custom' && cfg.theme !== 'custom') errors.primary = 'Pick two colours in #RRGGBB form.';
    if (whiteContrast(cfg.primary) < 4.5) errors.primary = 'This main colour is too light: white text on it would be hard to read. Pick a darker colour.';
    if (whiteContrast(cfg.accent) < 3) errors.accent = 'This button colour is too light for white text. Pick a darker colour.';
    if (body.book_url && !cfg.book_url) errors.book_url = 'Use a site path like /book or a full https:// link.';
    if (Object.keys(errors).length) throw new HttpError(422, 'Please fix the highlighted fields', errors);
    await execute('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)', ['customize', JSON.stringify(cfg.theme === 'forest' ? { ...cfg, theme_chosen: true } : cfg)]);
    revalidateTag('content');
    await logActivity(user.id, 'update', 'settings', 'customize');
    return json({ ok: true, config: cfg });
  });
}
