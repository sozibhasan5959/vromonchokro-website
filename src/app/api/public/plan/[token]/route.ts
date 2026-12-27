import { execute, queryOne } from '@/lib/db';
import { handle, HttpError, json } from '@/lib/server/api';
import { dhakaToday } from '@/lib/dates';
import { can, staffWho } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { notifyPerson } from '@/lib/server/booking-alerts';
import { addRequestNote, getPlanByToken } from '@/lib/server/dream';
import { publicFormGuard } from '@/lib/server/public-forms';
import { cleanText } from '@/lib/server/sanitize';

/** The guest's side of a tour plan: opened it, agrees with it, or asks for a change. */
export function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    await publicFormGuard('tour-plan', 30);
    const p = await getPlanByToken((await params).token);
    if (!p || p.status === 'draft') throw new HttpError(404, 'Not found');
    const b = await readJson(req);
    if (b.action === 'view') {
      await execute('UPDATE tour_plans SET viewed_at = COALESCE(viewed_at, NOW()), updated_at = updated_at WHERE id = ?', [p.id]);
      return json({ ok: true });
    }
    const url = `/erp/plans/${p.id}`;
    const tell = async (title: string, body: string) => {
      const r = p.request_id ? await queryOne<{ assigned_to: number | null }>('SELECT assigned_to FROM tour_requests WHERE id = ?', [p.request_id]) : null;
      const to = new Set([r?.assigned_to, p.created_by].filter((x): x is number => !!x));
      if (!to.size) for (const u of await staffWho(can.customTours)) to.add(u.id);
      for (const id of to) await notifyPerson(id, 0, { kind: 'dream', title, body, url });
    };
    if (b.action === 'accept') {
      if (p.status === 'closed' || (p.valid_until && p.valid_until < dhakaToday())) throw new HttpError(409, 'closed');
      if (p.status !== 'sent') return json({ ok: true });
      await execute("UPDATE tour_plans SET status = 'accepted', accepted_at = NOW() WHERE id = ? AND status = 'sent'", [p.id]);
      if (p.request_id) {
        await execute("UPDATE tour_requests SET status = 'accepted' WHERE id = ? AND status IN ('new','planning','offered')", [p.request_id]);
        await addRequestNote(p.request_id, null, `The guest agreed with plan ${p.plan_no}`);
      }
      await tell(`${p.name} প্ল্যানে রাজি হয়েছেন`, `${p.title} · ${p.plan_no}`);
      return json({ ok: true });
    }
    if (b.action === 'ask') {
      const text = cleanText(b.message, 1500).trim();
      if (text.length < 3) throw new HttpError(422, 'required');
      if (p.request_id) await addRequestNote(p.request_id, null, `The guest wrote on plan ${p.plan_no}:\n${text}`);
      await tell(`${p.name} প্ল্যানে বদল চেয়েছেন`, text.slice(0, 400));
      return json({ ok: true });
    }
    throw new HttpError(400, 'Unknown action');
  });
}
