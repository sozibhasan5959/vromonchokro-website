import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { METHOD_FIELDS, gatewayConfig, type PaymentMethodRow } from '@/lib/server/payments';
import { encryptionReady, open, seal } from '@/lib/server/secret-box';
import { cleanText } from '@/lib/server/sanitize';

/**
 * Save a payment method. Secrets are write-only: the browser never receives them back. An empty secret
 * field keeps the stored value; "clear_secrets" removes them.
 */
export function PUT(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.managePaymentSettings);
    const code = (await params).code;
    const row = await queryOne<PaymentMethodRow>('SELECT * FROM payment_methods WHERE code = ?', [code]);
    const spec = METHOD_FIELDS[code];
    if (!row || !spec) throw new HttpError(404, 'Unknown payment method');
    const b = await readJson(req);
    const errors: Record<string, string> = {};

    const config: Record<string, string> = {};
    for (const f of spec.config) {
      const v = cleanText(b.config?.[f.key], 255);
      if (f.options && v && !f.options.includes(v)) errors[`config.${f.key}`] = 'Choose one of the options';
      if (f.key === 'api_base' && v && !/^https:\/\/[a-z0-9.-]+(\/[\w./-]*)?$/i.test(v)) errors[`config.${f.key}`] = 'Must be an https:// address';
      config[f.key] = v;
    }

    let secretEnc = row.secret_enc;
    const incoming = Object.fromEntries(spec.secrets.map((f) => [f.key, typeof b.secrets?.[f.key] === 'string' ? b.secrets[f.key].trim() : '']));
    if (b.clear_secrets) secretEnc = null;
    else if (Object.values(incoming).some(Boolean)) {
      if (!encryptionReady()) throw new HttpError(422, 'PAYMENT_ENCRYPTION_KEY is not set on the server. Add it in Hostinger first (see the guide on this page), then save the credentials.');
      const current = open(row.secret_enc) || {};
      const merged: Record<string, string> = { ...current };
      for (const [k, v] of Object.entries(incoming)) if (v) merged[k] = v.slice(0, 500);
      secretEnc = seal(merged);
    }
    if (Object.keys(errors).length) throw new HttpError(422, 'Please fix the highlighted fields', errors);

    const enabled = !!b.is_enabled;
    const next: PaymentMethodRow = { ...row, config_json: JSON.stringify(config), secret_enc: secretEnc };
    if (enabled && row.kind === 'online' && !gatewayConfig(next)) throw new HttpError(422, 'Fill in every credential before turning this gateway on.');
    if (enabled && row.kind === 'manual' && spec.config.some((f) => f.key === 'account_no') && !config.account_no) throw new HttpError(422, 'Add the account number before turning this method on.');

    await execute(
      `UPDATE payment_methods SET is_enabled = ?, title_bn = ?, title_en = ?, instructions_bn = ?, instructions_en = ?, config_json = ?, secret_enc = ?, sort_order = ?, updated_by = ? WHERE code = ?`,
      [enabled ? 1 : 0, cleanText(b.title_bn, 120) || null, cleanText(b.title_en, 120) || null, cleanText(b.instructions_bn, 1000) || null, cleanText(b.instructions_en, 1000) || null,
        JSON.stringify(config), secretEnc, Number.isInteger(Number(b.sort_order)) ? Number(b.sort_order) : row.sort_order, user.id, code]);
    await logActivity(user.id, 'update', 'payment_method', code, { enabled, secrets_changed: Object.values(incoming).some(Boolean) || !!b.clear_secrets });
    return json({ ok: true });
  });
}
