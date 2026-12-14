import 'server-only';
import crypto from 'node:crypto';

/**
 * AES-256-GCM encryption for payment gateway credentials stored in the database.
 * The key comes from the PAYMENT_ENCRYPTION_KEY environment variable (32+ characters; see fallbackKey otherwise), so a database
 * dump or backup alone does not reveal gateway passwords. Changing the key makes saved secrets unreadable:
 * re-enter them in ERP > Payments if that happens.
 */
/** The key as set in the environment, forgiving copy-paste extras: spaces, line breaks and wrapping quotes. */
function rawKey(): string {
  return (process.env.PAYMENT_ENCRYPTION_KEY || '').trim().replace(/^(['"])([\s\S]*)\1$/, '$2').trim();
}

function primaryKey(): Buffer | null {
  const raw = rawKey();
  if (raw.length < 32) return null;
  return crypto.createHash('sha256').update(raw).digest();
}

/**
 * Fallback when PAYMENT_ENCRYPTION_KEY is not set: a key derived from the database credentials, which every
 * deployment has and which are never stored in the database or sent to the browser. A database dump alone
 * still reveals nothing. Changing the database password makes secrets saved this way unreadable (re-enter them).
 */
function fallbackKey(): Buffer | null {
  const pw = process.env.DB_PASSWORD || '';
  if (pw.length < 8) return null;
  return crypto.createHash('sha256').update(`vc-secret-box-v1|${process.env.DB_USER || ''}|${process.env.DB_NAME || ''}|${pw}`).digest();
}

function key(): Buffer | null {
  return primaryKey() || fallbackKey();
}

export const encryptionReady = () => key() !== null;

/** For the ERP warning: whether the running server sees the variable at all, and its length. Never the value. */
export function encryptionStatus(): { ready: boolean; present: boolean; length: number } {
  const present = Object.prototype.hasOwnProperty.call(process.env, 'PAYMENT_ENCRYPTION_KEY');
  const length = rawKey().length;
  return { ready: key() !== null, present, length };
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
  if (!sealed) return null;
  // Try the configured key, then the fallback, so adding PAYMENT_ENCRYPTION_KEY later keeps old secrets readable.
  for (const k of [primaryKey(), fallbackKey()]) {
    if (!k) continue;
    try {
      const [v, iv, tag, enc] = sealed.split('.');
      if (v !== 'v1') return null;
      const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(iv, 'base64'));
      d.setAuthTag(Buffer.from(tag, 'base64'));
      return JSON.parse(Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8'));
    } catch { /* wrong key: try the next */ }
  }
  return null;
}
