import { headers } from 'next/headers';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { pushTo, removeSub, saveSub, subCount, validSub, vapidKeys } from '@/lib/server/web-push';

/** This device's phone / desktop notifications: the server key, turn on, turn off, send a test. */
export function GET(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageBookings);
    return json({ publicKey: (await vapidKeys()).publicKey, devices: await subCount(user.id) });
  });
}

export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageBookings);
    const b = await readJson(req);
    if (b.action === 'test') {
      const r = await pushTo([user.id], { title: 'ভ্রমণচক্র ERP', body: 'নোটিফিকেশন চালু আছে। নতুন বুকিং এলে এভাবে জানাবে।', url: '/erp/notifications', tag: 'test' });
      if (!r.sent) throw new HttpError(422, 'No device got it. Turn notifications on again on this device.');
      return json({ ok: true, sent: r.sent });
    }
    if (b.action === 'unsubscribe') {
      if (typeof b.endpoint === 'string') await removeSub(user.id, b.endpoint);
      return json({ ok: true, devices: await subCount(user.id) });
    }
    const sub = validSub(b.subscription);
    if (!sub) throw new HttpError(422, 'This browser sent an invalid subscription.');
    const ua = (await headers()).get('user-agent') || '';
    const device = /iPhone|iPad/.test(ua) ? 'iPhone / iPad' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Browser';
    await saveSub(user.id, sub, `${device}${/Edg\//.test(ua) ? ' · Edge' : /Firefox/.test(ua) ? ' · Firefox' : /Chrome/.test(ua) ? ' · Chrome' : /Safari/.test(ua) ? ' · Safari' : ''}`);
    return json({ ok: true, devices: await subCount(user.id) });
  });
}
