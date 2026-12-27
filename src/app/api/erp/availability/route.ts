import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { connectionInfo, removeCredential, saveApiKey, saveServiceAccount, SheetsError } from '@/lib/server/google-sheets';
import { encryptionReady } from '@/lib/server/secret-box';

/** Google connection used to read partner sheets. Secrets are sealed in app_secrets and never sent back. */
export function GET(req: Request) {
  return handle(async () => {
    await adminGuard(req, can.viewAvailability);
    return json(await connectionInfo());
  });
}

export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageSettings);
    if (!encryptionReady()) throw new HttpError(409, 'Set PAYMENT_ENCRYPTION_KEY on the server first (see docs/AVAILABILITY_SHEETS.md), or put the key in GOOGLE_SERVICE_ACCOUNT_JSON.');
    const b = await readJson(req);
    try {
      if (b.kind === 'service_account') {
        const email = await saveServiceAccount(String(b.json || ''), user.id);
        await logActivity(user.id, 'update', 'google_connection', 'service_account');
        return json({ ok: true, email });
      }
      if (b.kind === 'api_key') {
        await saveApiKey(String(b.key || ''), user.id);
        await logActivity(user.id, 'update', 'google_connection', 'api_key');
        return json({ ok: true });
      }
    } catch (e) {
      if (e instanceof SheetsError) throw new HttpError(422, e.message);
      throw e;
    }
    throw new HttpError(400, 'Unknown connection type');
  });
}

export function DELETE(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageSettings);
    const name = new URL(req.url).searchParams.get('name');
    if (name !== 'google_service_account' && name !== 'google_api_key') throw new HttpError(400, 'Unknown key');
    await removeCredential(name);
    await logActivity(user.id, 'delete', 'google_connection', name);
    return json({ ok: true });
  });
}
