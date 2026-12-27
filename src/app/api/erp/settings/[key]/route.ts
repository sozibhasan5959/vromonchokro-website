import { revalidateTag } from 'next/cache';
import { execute, queryOne } from '@/lib/db';
import { getSettingGroup } from '@/lib/admin/settings';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { cleanText } from '@/lib/server/sanitize';

export function PUT(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageSettings);
    const g = getSettingGroup((await params).key);
    if (!g) throw new HttpError(404, 'Unknown settings group');
    const body = await readJson(req);
    const errors: Record<string, string> = {};
    let value: unknown;

    if (g.list) {
      if (!Array.isArray(body.items)) throw new HttpError(422, 'items must be a list');
      value = body.items.slice(0, 12).map((it: Record<string, unknown>) => Object.fromEntries(g.list!.map((c) => [c.key, cleanText(it?.[c.key], 120)]))).filter((it: Record<string, string>) => it.value);
    } else {
      const old = await queryOne<{ setting_value: string }>('SELECT setting_value FROM settings WHERE setting_key = ?', [g.key]);
      const merged: Record<string, unknown> = old ? JSON.parse(old.setting_value || '{}') : {};
      for (const f of g.fields!) {
        if (!(f.key in body)) continue;
        const raw = body[f.key];
        if (f.type === 'checkbox') { merged[f.key] = !!raw; continue; }
        const v = cleanText(raw, f.type === 'number' ? 20 : f.max ?? 1000);
        if (!v) { merged[f.key] = ''; continue; }
        if (f.type === 'number') {
          const n = Number(v);
          if (Number.isFinite(n) && ((n >= (f.min ?? -Infinity) && n <= (f.max ?? Infinity)) || (f.orZero && n === 0))) merged[f.key] = n;
          else errors[f.key] = `Write a number from ${f.min} to ${f.max}`;
          continue;
        }
        const bad =
          (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) ||
          (f.type === 'phone' && !/^\+?[0-9 ()-]{6,20}$/.test(v)) ||
          (f.type === 'url' && !(/^https?:\/\/\S+$/.test(v) || /^\/(?!\/)\S*$/.test(v))) ||
          (f.type === 'image' && !/^(\/(seed|uploads|brand)\/|https:\/\/)\S+$/.test(v)) ||
          (f.type === 'pattern' && f.pattern && !new RegExp(f.pattern).test(v)) ||
          (f.type === 'select' && !f.options?.some((o) => o.v === v)) ||
          (f.key === 'map_embed_url' && !/^https:\/\/www\.google\.com\/maps\/embed/.test(v));
        if (bad) errors[f.key] = 'Invalid format';
        else merged[f.key] = v;
      }
      value = merged;
    }
    if (Object.keys(errors).length) throw new HttpError(422, 'Please fix the highlighted fields', errors);
    await execute('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)', [g.key, JSON.stringify(value)]);
    revalidateTag('content');
    await logActivity(user.id, 'update', 'settings', g.key);
    return json({ ok: true });
  });
}
