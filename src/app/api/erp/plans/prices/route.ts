import { execute } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { cleanPlan } from '@/lib/server/dream';

/** Keep a line for next time. The same name in the same part is updated with the new price. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.customTours);
    const [i] = cleanPlan({ items: [await readJson(req)] }).items;
    if (!i?.title) throw new HttpError(422, 'Write a name first.');
    await execute('INSERT INTO plan_prices (grp, title, note, unit, rate, cost, created_by) VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE note = VALUES(note), unit = VALUES(unit), rate = VALUES(rate), cost = VALUES(cost), updated_at = NOW()',
      [i.g, i.title, i.note || null, i.unit, i.rate, i.cost, user.id]);
    return json({ ok: true });
  });
}

/** DELETE { id }: take a saved price off the list. Plans that use it keep it. */
export function DELETE(req: Request) {
  return handle(async () => {
    await adminGuard(req, can.customTours);
    const id = Number((await readJson(req)).id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid id');
    await execute('DELETE FROM plan_prices WHERE id = ?', [id]);
    return json({ ok: true });
  });
}
