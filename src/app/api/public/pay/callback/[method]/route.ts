import { NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { settleOnlinePayment } from '@/lib/server/payments';
import { publicOrigin } from '@/lib/server/request';
import { lp, type Locale } from '@/lib/i18n';

/**
 * Where the gateway sends the customer back (GET or POST). The redirect itself proves nothing:
 * settleOnlinePayment asks the gateway's API directly before marking anything paid.
 */
async function handleReturn(req: Request) {
  const url = new URL(req.url);
  const ref = url.searchParams.get('ref') || '';
  const r = url.searchParams.get('r');
  let valId: string | undefined;
  if (req.method === 'POST') {
    const form = await req.formData().catch(() => null);
    const v = form?.get('val_id');
    if (typeof v === 'string' && /^[\w-]{4,80}$/.test(v)) valId = v;
  }
  const origin = await publicOrigin();
  if (!/^VCP[A-Z0-9]{8,40}$/.test(ref)) return NextResponse.redirect(`${origin}/`, 303);
  const before = await queryOne<{ awaiting_payment: number }>('SELECT b.awaiting_payment FROM booking_payments p JOIN bookings b ON b.id = p.booking_id WHERE p.gateway_ref = ?', [ref]);
  const res = await settleOnlinePayment(ref, { valId });
  const b = await queryOne<{ locale: string }>('SELECT b.locale FROM booking_payments p JOIN bookings b ON b.id = p.booking_id WHERE p.gateway_ref = ?', [ref]);
  if (!res.token) return NextResponse.redirect(`${origin}/`, 303);
  const flag = res.ok ? 'success' : r === 'cancel' ? 'cancelled' : 'failed';
  const loc = (b?.locale as Locale) || 'en';
  if (res.ok) return NextResponse.redirect(`${origin}${lp(loc, `/booking/${res.token}`)}?pay=success${Number(before?.awaiting_payment) ? '&new=1' : ''}`, 303);
  return NextResponse.redirect(`${origin}${lp(loc, `/booking/${res.token}${Number(before?.awaiting_payment) ? '/pay' : ''}`)}?pay=${flag}`, 303);
}

export const GET = handleReturn;
export const POST = handleReturn;
