import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { readJson } from '@/lib/server/admin-resource';
import { can, logActivity } from '@/lib/server/auth';
import { notifyPerson } from '@/lib/server/booking-alerts';
import { newReference } from '@/lib/server/public-forms';
import { LEAD_SOURCES } from '@/lib/leads';
import { cleanText } from '@/lib/server/sanitize';

/** A lead a staff member brought: someone who called or wrote on WhatsApp or Facebook. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageEnquiries);
    const b = await readJson(req);
    const name = cleanText(String(b.name || ''), 120).trim();
    const phone = String(b.phone || '').replace(/[^\d+]/g, '').slice(0, 20);
    if (name.length < 2) throw new HttpError(422, 'Write the name.');
    if (phone.replace(/\D/g, '').length < 8) throw new HttpError(422, 'Write a phone or WhatsApp number.');
    const source = LEAD_SOURCES[b.source] ? String(b.source) : 'other';
    let to = user.id;
    if (Number(b.assigned_to) && Number(b.assigned_to) !== user.id) {
      if (!can.assign(user)) throw new HttpError(403, 'You cannot give enquiries to other people.');
      if (!(await queryOne('SELECT id FROM users WHERE id = ? AND is_active = 1', [Number(b.assigned_to)]))) throw new HttpError(422, 'Unknown user');
      to = Number(b.assigned_to);
    }
    if (b.allow_twice !== true) {
      const old = await queryOne("SELECT id FROM enquiries WHERE status IN ('new','contacted','follow_up') AND RIGHT(REGEXP_REPLACE(phone, '[^0-9]', ''), 10) = ? LIMIT 1", [phone.replace(/\D/g, '').slice(-10)]);
      if (old) throw new HttpError(409, 'This phone number already has an open enquiry in the ERP.');
    }
    for (let i = 0; i < 5; i++) {
      const ref = newReference();
      try {
        const r = await execute("INSERT INTO enquiries (reference, kind, name, phone, destination, message, source, locale, assigned_to, created_by) VALUES (?, 'general', ?, ?, ?, ?, ?, 'bn', ?, ?)",
          [ref, name, phone, b.destination ? cleanText(String(b.destination), 160) : null, b.message ? cleanText(String(b.message), 3000) : null, source, to, user.id]);
        await notifyPerson(to, user.id, { kind: 'assign', title: 'কোয়েরি আপনাকে দেওয়া হয়েছে', body: `${name} · ${ref}`, url: `/erp/enquiries/${r.insertId}` });
        await logActivity(user.id, 'create', 'enquiry', String(r.insertId), { reference: ref });
        return json({ ok: true, id: r.insertId, reference: ref }, 201);
      } catch (e) { if ((e as { code?: string }).code !== 'ER_DUP_ENTRY') throw e; }
    }
    throw new Error('Could not allocate an enquiry reference');
  });
}
