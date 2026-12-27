import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { encryptionReady } from '@/lib/server/secret-box';
import { mailConfig, mailState, removeMail, saveMail, sendMail } from '@/lib/server/mailer';

/** The mailbox invoices are sent from (admins). POST { action: 'save', host, port, user, pass, from_name } | 'test' (to the mailbox itself) | 'remove'. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageSettings);
    const b = await readJson(req);
    if (b.action === 'remove') { await removeMail(); await logActivity(user.id, 'delete', 'smtp', 'mailbox'); return json({ ok: true, ...(await mailState()) }); }
    if (b.action === 'test') {
      const c = await mailConfig();
      if (!c) throw new HttpError(422, 'Save the mailbox first.');
      try { await sendMail(c.user, 'ভ্রমণচক্র ERP: test', 'E-mail from the ERP works.', '<p>E-mail from the ERP works.</p>'); } catch (e) { throw new HttpError(422, (e as Error).message); }
      return json({ ok: true, to: c.user });
    }
    if (b.action !== 'save') throw new HttpError(400, 'Unknown action');
    if (!encryptionReady()) throw new HttpError(422, 'The server has no encryption key, so the password cannot be stored safely. Set PAYMENT_ENCRYPTION_KEY in the hosting panel.');
    const host = String(b.host || '').trim().toLowerCase(), port = String(b.port || '').trim(), mail = String(b.user || '').trim();
    if (!/^[a-z0-9.-]{3,120}$/.test(host)) throw new HttpError(422, 'Server name: something like smtp.hostinger.com');
    if (!/^\d{2,5}$/.test(port)) throw new HttpError(422, 'Port: 465 or 587');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) throw new HttpError(422, 'Enter the full e-mail address of the mailbox.');
    const pass = String(b.pass || '') || (await mailConfig())?.pass || '';
    if (!pass) throw new HttpError(422, 'Enter the mailbox password.');
    try { await saveMail({ host, port, user: mail, pass, from_name: String(b.from_name || '').replace(/[\r\n"<>]/g, '').trim().slice(0, 80) }, user.id); } catch (e) { throw new HttpError(422, (e as Error).message); }
    await logActivity(user.id, 'update', 'smtp', 'mailbox');
    return json({ ok: true, ...(await mailState()) });
  });
}
