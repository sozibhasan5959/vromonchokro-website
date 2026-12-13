import { settleOnlinePayment } from '@/lib/server/payments';

/** Server-to-server notification (SSLCommerz IPN). Verified against the gateway API before use. */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const ref = String(form?.get('tran_id') || '');
  const valId = String(form?.get('val_id') || '') || undefined;
  if (/^VCP[A-Z0-9]{8,40}$/.test(ref)) await settleOnlinePayment(ref, { valId: valId && /^[\w-]{4,80}$/.test(valId) ? valId : undefined }).catch((e) => console.error('ipn', e));
  return new Response('OK', { headers: { 'Cache-Control': 'no-store' } });
}
