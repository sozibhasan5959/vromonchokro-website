import 'server-only';
import crypto from 'node:crypto';

/**
 * AES-256-GCM encryption for payment gateway credentials stored in the database.
 * The key comes only from the PAYMENT_ENCRYPTION_KEY environment variable (32+ characters), so a database
 * dump or backup alone does not reveal gateway passwords. Changing the key makes saved secrets unreadable:
 * re-enter them in ERP > Payments if that happens.
 */
/** The key as set in the environment, forgiving copy-paste extras: spaces, line breaks and wrapping quotes. */
function rawKey(): string {
  return (process.env.PAYMENT_ENCRYPTION_KEY || '').trim().replace(/^(['"])([\s\S]*)\1$/, '$2').trim();
}

function key(): Buffer | null {
  const raw = rawKey();
  if (raw.length < 32) return null;
  return crypto.createHash('sha256').update(raw).digest();
}

export const encryptionReady = () => key() !== null;

/** For the ERP warning: whether the running server sees the variable at all, and its length. Never the value. */
export function encryptionStatus(): { ready: boolean; present: boolean; length: number } {
  const present = Object.prototype.hasOwnProperty.call(process.env, 'PAYMENT_ENCRYPTION_KEY');
  const length = rawKey().length;
  return { ready: length >= 32, present, length };
}

export function seal(data: Record<string, string>): string {
  const k = key();
  if (!k) throw new Error('PAYMENT_ENCRYPTION_KEY is not set');
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const enc = Buffer.concat([c.update(JSON.stringify(data), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join('.');
}

export function open(sealed: string | null | undefined): Record<string, string> | null {
  const k = key();
  if (!k || !sealed) return null;
  try {
    const [v, iv, tag, enc] = sealed.split('.');
    if (v !== 'v1') return null;
    const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return JSON.parse(Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8'));
  } catch {
    return null;
  }
}
