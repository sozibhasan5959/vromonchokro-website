import 'server-only';
import nodemailer from 'nodemailer';
import { execute, queryOne } from '@/lib/db';
import { open, seal } from './secret-box';

/**
 * Optional e-mail (SMTP): only used for the one message a guest gets when the invoice is released.
 * The mailbox password is sealed in app_secrets and never sent back to the browser.
 */
export type MailConfig = { host: string; port: string; user: string; pass: string; from_name: string };

export async function mailConfig(): Promise<MailConfig | null> {
  const row = await queryOne<{ sealed: string }>("SELECT sealed FROM app_secrets WHERE name = 'smtp'").catch(() => null);
  return open(row?.sealed) as MailConfig | null;
}
/** What the ERP page may know: everything except the password. */
export async function mailState() {
  const c = await mailConfig();
  return c ? { on: true, host: c.host, port: c.port, user: c.user, from_name: c.from_name } : { on: false, host: 'smtp.hostinger.com', port: '465', user: '', from_name: '' };
}

const transport = (c: MailConfig) => nodemailer.createTransport({
  host: c.host, port: Number(c.port), secure: Number(c.port) === 465, auth: { user: c.user, pass: c.pass },
  connectionTimeout: 12_000, greetingTimeout: 12_000, socketTimeout: 20_000,
});

function explain(e: unknown): string {
  const x = e as { code?: string; message?: string };
  if (x.code === 'EAUTH') return 'The mail server refused the e-mail address or password. Check both and try again.';
  if (['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS'].includes(x.code || '')) return 'Could not reach the mail server. Check the server name and port (465 or 587).';
  return `The mail was not sent: ${(x.message || 'unknown problem').slice(0, 200)}`;
}

/** Checks the login with the mail server before anything is stored. */
export async function saveMail(c: MailConfig, userId: number) {
  const t = transport(c);
  try { await t.verify(); } catch (e) { throw new Error(explain(e)); } finally { t.close(); }
  await execute(
    "INSERT INTO app_secrets (name, sealed, meta, updated_by) VALUES ('smtp', ?, ?, ?) ON DUPLICATE KEY UPDATE sealed = VALUES(sealed), meta = VALUES(meta), updated_by = VALUES(updated_by)",
    [seal(c), JSON.stringify({ user: c.user, host: c.host }), userId]);
}
export const removeMail = () => execute("DELETE FROM app_secrets WHERE name = 'smtp'");

export async function sendMail(to: string, subject: string, text: string, html: string) {
  const c = await mailConfig();
  if (!c) throw new Error('E-mail is not set up yet (ERP > Notifications).');
  const t = transport(c);
  try { await t.sendMail({ from: { name: c.from_name || 'VromonChokro', address: c.user }, to, subject, text, html }); } catch (e) { throw new Error(explain(e)); } finally { t.close(); }
}
