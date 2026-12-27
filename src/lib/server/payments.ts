import 'server-only';
import crypto from 'node:crypto';
import { execute, query, queryOne } from '../db';
import { open } from './secret-box';

export type PaymentMethodRow = {
  code: string; kind: 'manual' | 'online'; is_enabled: number; sort_order: number; title_bn: string | null; title_en: string | null;
  instructions_bn: string | null; instructions_en: string | null; config_json: string | null; secret_enc: string | null; updated_at: string;
};

/** What each method needs. Drives the ERP form, the guidance text and server-side validation. */
export const METHOD_FIELDS: Record<string, { config: { key: string; label: string; help?: string; options?: string[] }[]; secrets: { key: string; label: string; help?: string }[] }> = {
  bkash: { config: [{ key: 'account_no', label: 'bKash number' }, { key: 'account_type', label: 'Account type', options: ['Personal', 'Agent', 'Merchant'] }], secrets: [] },
  nagad: { config: [{ key: 'account_no', label: 'Nagad number' }, { key: 'account_type', label: 'Account type', options: ['Personal', 'Agent', 'Merchant'] }], secrets: [] },
  rocket: { config: [{ key: 'account_no', label: 'Rocket number (with check digit)' }, { key: 'account_type', label: 'Account type', options: ['Personal', 'Agent', 'Merchant'] }], secrets: [] },
  bank: { config: [{ key: 'bank_name', label: 'Bank name' }, { key: 'account_name', label: 'Account name' }, { key: 'account_no', label: 'Account number' }, { key: 'branch', label: 'Branch' }, { key: 'routing_no', label: 'Routing number' }], secrets: [] },
  cash: { config: [], secrets: [] },
  eps: {
    config: [
      { key: 'mode', label: 'Mode', options: ['sandbox', 'live'], help: 'Use sandbox with the test credentials EPS gives you first. Switch to live only after a successful test payment.' },
      { key: 'merchant_id', label: 'Merchant ID' },
      { key: 'store_id', label: 'Store ID' },
      { key: 'username', label: 'API username' },
      { key: 'api_base', label: 'API base URL (optional)', help: 'Leave empty to use the default. If EPS gives you a different API address, paste it here, e.g. https://sandboxpgapi.eps.com.bd' },
    ],
    secrets: [{ key: 'password', label: 'API password' }, { key: 'hash_key', label: 'Hash key', help: 'EPS calls this the "Hash Key". It signs every request.' }],
  },
  sslcommerz: {
    config: [
      { key: 'mode', label: 'Mode', options: ['sandbox', 'live'], help: 'Sandbox store IDs come from developer.sslcommerz.com. Live store IDs come after SSLCommerz approves your merchant account.' },
      { key: 'store_id', label: 'Store ID' },
    ],
    secrets: [{ key: 'store_password', label: 'Store password', help: 'The API store password from SSLCommerz, not your merchant panel login password.' }],
  },
};

export const METHOD_LABEL: Record<string, string> = { bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket', bank: 'Bank', cash: 'Cash', eps: 'EPS', sslcommerz: 'SSLCommerz', other: 'Other', card: 'Card' };

const parse = (v: string | null) => { try { return JSON.parse(v || '{}') as Record<string, string>; } catch { return {}; } };

export async function allMethods() {
  return query<PaymentMethodRow>('SELECT * FROM payment_methods ORDER BY sort_order, code');
}

export type PublicMethod = { code: string; kind: 'manual' | 'online'; title: string; instructions: string; details: [string, string][] };

/** Enabled methods for the customer: no secrets, only public account details. Online gateways only when fully configured. */
export async function publicMethods(locale: string): Promise<PublicMethod[]> {
  const rows = await query<PaymentMethodRow>('SELECT * FROM payment_methods WHERE is_enabled = 1 ORDER BY sort_order, code').catch(() => []);
  const out: PublicMethod[] = [];
  for (const r of rows) {
    if (r.kind === 'online' && !gatewayConfig(r)) continue;
    const c = parse(r.config_json);
    const details: [string, string][] = r.kind === 'manual'
      ? (METHOD_FIELDS[r.code]?.config || []).filter((f) => c[f.key]).map((f) => [f.label, c[f.key]])
      : [];
    out.push({
      code: r.code, kind: r.kind, details,
      title: (locale === 'en' ? r.title_en : r.title_bn) || r.title_en || r.code,
      instructions: (locale === 'en' ? r.instructions_en : r.instructions_bn) || r.instructions_en || '',
    });
  }
  return out;
}

type GatewayConfig = { code: string; mode: 'sandbox' | 'live'; config: Record<string, string>; secrets: Record<string, string> };

/** Full config with decrypted secrets, or null when something required is missing. Server-only. */
export function gatewayConfig(r: PaymentMethodRow): GatewayConfig | null {
  if (r.kind !== 'online') return null;
  const config = parse(r.config_json);
  const secrets = open(r.secret_enc);
  if (!secrets) return null;
  const spec = METHOD_FIELDS[r.code];
  if (!spec) return null;
  for (const f of spec.config) if (f.key !== 'api_base' && f.key !== 'merchant_id' && !config[f.key]) return null;
  for (const f of spec.secrets) if (!secrets[f.key]) return null;
  return { code: r.code, mode: config.mode === 'live' ? 'live' : 'sandbox', config, secrets };
}

export async function loadGateway(code: string) {
  const r = await queryOne<PaymentMethodRow>('SELECT * FROM payment_methods WHERE code = ? AND kind = ? AND is_enabled = 1', [code, 'online']);
  return r ? gatewayConfig(r) : null;
}

export function newGatewayRef() {
  return `VCP${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export type InitInput = {
  ref: string; amount: number; invoiceNo: string; productName: string;
  customer: { name: string; phone: string; email?: string | null; address?: string | null };
  urls: { success: string; fail: string; cancel: string; ipn: string }; ip: string;
};
export type VerifyResult = { ok: boolean; amount: number; currency: string; raw: Record<string, unknown>; message?: string };

const timeout = () => AbortSignal.timeout(25_000);
const pickKey = (o: Record<string, any>, ...keys: string[]) => { for (const k of keys) if (o?.[k] !== undefined && o[k] !== null) return o[k]; return undefined; };
const trim = (o: unknown) => JSON.parse(JSON.stringify(o ?? {}, (_k, v) => (typeof v === 'string' ? v.slice(0, 300) : v)));

/* ------------------------------------------------------------------ SSLCommerz (API v4) */
const SSL_BASE = { sandbox: 'https://sandbox.sslcommerz.com', live: 'https://securepay.sslcommerz.com' };

async function sslInit(g: GatewayConfig, i: InitInput): Promise<string> {
  const body = new URLSearchParams({
    store_id: g.config.store_id, store_passwd: g.secrets.store_password,
    total_amount: i.amount.toFixed(2), currency: 'BDT', tran_id: i.ref,
    success_url: i.urls.success, fail_url: i.urls.fail, cancel_url: i.urls.cancel, ipn_url: i.urls.ipn,
    cus_name: i.customer.name, cus_email: i.customer.email || 'noemail@example.com', cus_phone: i.customer.phone,
    cus_add1: i.customer.address || 'Bangladesh', cus_city: 'Dhaka', cus_country: 'Bangladesh',
    shipping_method: 'NO', num_of_item: '1', product_name: i.productName.slice(0, 250), product_category: 'Travel', product_profile: 'general',
    value_a: i.invoiceNo,
  });
  const res = await fetch(`${SSL_BASE[g.mode]}/gwprocess/v4/api.php`, { method: 'POST', body, signal: timeout() });
  const data = await res.json().catch(() => ({}));
  if (data?.status !== 'SUCCESS' || !data?.GatewayPageURL) throw new Error(`SSLCommerz: ${data?.failedreason || 'could not start payment'}`);
  return String(data.GatewayPageURL);
}

async function sslVerify(g: GatewayConfig, ref: string, valId?: string): Promise<VerifyResult> {
  const auth = `store_id=${encodeURIComponent(g.config.store_id)}&store_passwd=${encodeURIComponent(g.secrets.store_password)}&format=json`;
  let row: Record<string, any> | null = null;
  if (valId) {
    const r = await fetch(`${SSL_BASE[g.mode]}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(valId)}&${auth}`, { signal: timeout() });
    row = await r.json().catch(() => null);
  }
  if (!row || row.tran_id !== ref) {
    const r = await fetch(`${SSL_BASE[g.mode]}/validator/api/merchantTransIDvalidationAPI.php?tran_id=${encodeURIComponent(ref)}&${auth}`, { signal: timeout() });
    const list = await r.json().catch(() => null);
    row = (list?.element || []).find((e: any) => e.status === 'VALID' || e.status === 'VALIDATED') || list?.element?.[0] || null;
  }
  const ok = !!row && (row.status === 'VALID' || row.status === 'VALIDATED') && row.tran_id === ref;
  return { ok, amount: Number(row?.currency_amount ?? row?.amount ?? 0), currency: String(row?.currency_type || row?.currency || 'BDT'), raw: trim(row), message: row?.status };
}

/* ------------------------------------------------------------------ EPS (Easy Payment System) */
// Endpoints and field names follow EPS's merchant API (v1) as publicly described. Test with sandbox credentials
// before going live: if EPS's documentation for your account differs, set "API base URL" in ERP > Payments.
const EPS_BASE = { sandbox: 'https://sandboxpgapi.eps.com.bd', live: 'https://pgapi.eps.com.bd' };
const epsHash = (key: string, data: string) => crypto.createHmac('sha512', Buffer.from(key, 'utf8')).update(data, 'utf8').digest('base64');
const epsBase = (g: GatewayConfig) => (g.config.api_base || EPS_BASE[g.mode]).replace(/\/+$/, '').replace(/\/v1$/i, '');

async function epsToken(g: GatewayConfig): Promise<string> {
  const res = await fetch(`${epsBase(g)}/v1/Auth/GetToken`, {
    method: 'POST', signal: timeout(),
    headers: { 'Content-Type': 'application/json', 'x-hash': epsHash(g.secrets.hash_key, g.config.username) },
    body: JSON.stringify({ userName: g.config.username, password: g.secrets.password }),
  });
  const data = await res.json().catch(() => ({}));
  const token = pickKey(data, 'token', 'Token');
  if (!token) throw new Error(`EPS: ${pickKey(data, 'errorMessage', 'ErrorMessage') || 'authentication failed'}`);
  return String(token);
}

async function epsInit(g: GatewayConfig, i: InitInput): Promise<string> {
  const token = await epsToken(g);
  const res = await fetch(`${epsBase(g)}/v1/EPSEngine/InitializeEPS`, {
    method: 'POST', signal: timeout(),
    headers: { 'Content-Type': 'application/json', 'x-hash': epsHash(g.secrets.hash_key, i.ref), Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      merchantId: g.config.merchant_id || undefined, storeId: g.config.store_id, CustomerOrderId: i.invoiceNo, merchantTransactionId: i.ref,
      transactionTypeId: 1, financialEntityId: 0, transitionStatusId: 0, totalAmount: Number(i.amount.toFixed(2)), ipAddress: i.ip, version: '1',
      successUrl: i.urls.success, failUrl: i.urls.fail, cancelUrl: i.urls.cancel,
      customerName: i.customer.name, customerEmail: i.customer.email || 'noemail@example.com', customerPhone: i.customer.phone,
      customerAddress: i.customer.address || 'Bangladesh', customerCity: 'Dhaka', customerState: 'Dhaka', customerPostcode: '1000', customerCountry: 'BD',
      productName: i.productName.slice(0, 200), productProfile: 'general', productCategory: 'Travel', noOfItem: 1, valueA: i.invoiceNo,
    }),
  });
  const data = await res.json().catch(() => ({}));
  const url = pickKey(data, 'RedirectURL', 'redirectURL', 'redirectUrl');
  if (!url) throw new Error(`EPS: ${pickKey(data, 'ErrorMessage', 'errorMessage') || 'could not start payment'}`);
  return String(url);
}

async function epsVerify(g: GatewayConfig, ref: string): Promise<VerifyResult> {
  const token = await epsToken(g);
  const res = await fetch(`${epsBase(g)}/v1/EPSEngine/CheckMerchantTransactionStatus?merchantTransactionId=${encodeURIComponent(ref)}`, {
    signal: timeout(), headers: { 'x-hash': epsHash(g.secrets.hash_key, ref), Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  const status = String(pickKey(data, 'Status', 'status') || '');
  const theirRef = String(pickKey(data, 'MerchantTransactionId', 'merchantTransactionId') || ref);
  return { ok: /^success$/i.test(status) && theirRef === ref, amount: Number(pickKey(data, 'TotalAmount', 'totalAmount') || 0), currency: 'BDT', raw: trim(data), message: status };
}

export async function startGatewayPayment(g: GatewayConfig, i: InitInput) {
  if (g.code === 'sslcommerz') return sslInit(g, i);
  if (g.code === 'eps') return epsInit(g, i);
  throw new Error('Unknown gateway');
}

export async function verifyGatewayPayment(g: GatewayConfig, ref: string, extra: { valId?: string } = {}) {
  if (g.code === 'sslcommerz') return sslVerify(g, ref, extra.valId);
  if (g.code === 'eps') return epsVerify(g, ref);
  throw new Error('Unknown gateway');
}

/**
 * Settle an online payment after a gateway callback. Marks it verified only when the gateway's own API
 * confirms success and the amount matches what we asked for. Idempotent: safe to call from both the
 * browser return and the IPN.
 */
export async function settleOnlinePayment(ref: string, extra: { valId?: string } = {}): Promise<{ token: string | null; ok: boolean }> {
  const p = await queryOne<{ id: number; booking_id: number; amount: string; method: string; status: string; token: string }>(
    'SELECT p.id, p.booking_id, p.amount, p.method, p.status, b.token FROM booking_payments p JOIN bookings b ON b.id = p.booking_id WHERE p.gateway_ref = ?', [ref]);
  if (!p) return { token: null, ok: false };
  if (p.status === 'verified') return { token: p.token, ok: true };
  const g = await loadGateway(p.method);
  if (!g) return { token: p.token, ok: false };
  let v: VerifyResult;
  try { v = await verifyGatewayPayment(g, ref, extra); }
  catch (e) { v = { ok: false, amount: 0, currency: 'BDT', raw: { error: (e as Error).message } }; }
  const amountOk = v.ok && v.amount + 0.01 >= Number(p.amount) && (v.currency || 'BDT').toUpperCase() === 'BDT';
  const upd = await execute(
    `UPDATE booking_payments SET status = ?, gateway_data = ?, trx_id = COALESCE(?, trx_id), confirmed_at = IF(? = 'verified', NOW(), confirmed_at) WHERE id = ? AND status <> 'verified'`,
    [amountOk ? 'verified' : 'failed', JSON.stringify(v.raw).slice(0, 4000), String((v.raw as any)?.bank_tran_id || (v.raw as any)?.TransactionId || '') || null, amountOk ? 'verified' : 'failed', p.id],
  );
  const { getBooking, recalcBooking } = await import('./bookings');
  const wasDraft = Number((await getBooking(p.booking_id))?.awaiting_payment) === 1;
  await recalcBooking(p.booking_id);
  // The first payment announces the booking itself; later ones get their own message.
  if (amountOk && upd.affectedRows && !wasDraft) (await import('./booking-alerts')).queuePaymentAlert(p.booking_id, p.id);
  return { token: p.token, ok: amountOk };
}
