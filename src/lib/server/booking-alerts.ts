import 'server-only';
import { execute, query, queryOne } from '@/lib/db';
import { siteUrl } from '@/lib/seo';
import { notifySettings, sendTelegram, tgEscape as esc } from './telegram';
import { pushTo } from './web-push';

/** Staff who work on bookings (same list as can.manageBookings) get the in-app chime and phone notifications. */
export const ALERT_ROLES = ['super_admin', 'admin', 'support', 'reservations', 'accounts'];
const SOURCE: Record<string, string> = {
  website: 'ওয়েবসাইট', ai_assistant: 'AI চ্যাট', enquiry: 'এনকোয়ারি থেকে', walk_in: 'অফিসে এসে', phone: 'ফোনে', whatsapp: 'WhatsApp', facebook: 'Facebook', erp: 'ERP',
};
export const sourceLabel = (s: string | null) => SOURCE[s || ''] || s || 'ওয়েবসাইট';

type Row = {
  id: number; invoice_no: string; status: string; name: string; phone: string; item_title: string | null; destination: string | null;
  check_in: string | null; check_out: string | null; adults: number; children: number; total: string; paid_amount: string; currency: string;
  source: string | null; created_by: number | null; creator: string | null; customer_note: string | null; alerted_at: string | null; awaiting_payment: number;
};

const money = (n: number) => `৳${Math.round(n).toLocaleString('en-IN')}`;
const day = (d: string | null) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
const nightsOf = (a: string | null, b: string | null) => (a && b ? Math.round((Date.parse(String(b).slice(0, 10)) - Date.parse(String(a).slice(0, 10))) / 86_400_000) : 0);

async function load(id: number) {
  const b = await queryOne<Row>(
    `SELECT b.id, b.invoice_no, b.status, b.name, b.phone, b.item_title, b.destination, DATE_FORMAT(b.check_in, '%Y-%m-%d') AS check_in,
            DATE_FORMAT(b.check_out, '%Y-%m-%d') AS check_out, b.adults, b.children, b.total, b.paid_amount, b.currency, b.source, b.created_by,
            u.name AS creator, b.customer_note, b.alerted_at, b.awaiting_payment
       FROM bookings b LEFT JOIN users u ON u.id = b.created_by WHERE b.id = ?`, [id]);
  if (!b) return null;
  const rooms = await query<{ name: string; qty: number }>(
    'SELECT COALESCE(r.name_bn, r.name_en) AS name, br.qty FROM booking_rooms br JOIN property_rooms r ON r.id = br.room_id WHERE br.booking_id = ? ORDER BY br.id', [id]).catch(() => []);
  const pay = await queryOne<{ amount: string; method: string; trx_id: string | null }>(
    "SELECT amount, method, trx_id FROM booking_payments WHERE booking_id = ? AND status IN ('pending','verified') ORDER BY id LIMIT 1", [id]).catch(() => null);
  return { b, rooms, pay };
}

/** The Telegram message: everything staff need to call the guest back, in Bangla. */
export function telegramText(x: NonNullable<Awaited<ReturnType<typeof load>>>): string {
  const { b, rooms, pay } = x;
  const n = nightsOf(b.check_in, b.check_out);
  const lines = [
    `🔔 <b>নতুন বুকিং</b> · ${esc(b.invoice_no)}`,
    b.item_title || b.destination ? `🏷 ${esc(b.item_title || b.destination || '')}` : '',
    `👤 ${esc(b.name)} · 📞 ${esc(b.phone)}`,
    b.check_in ? `📅 ${day(b.check_in)}${b.check_out && b.check_out !== b.check_in ? ` → ${day(b.check_out)}${n > 0 ? ` (${n} রাত)` : ''}` : b.check_out ? ' (ডে ট্রিপ)' : ''}` : '',
    `👥 ${b.adults} জন বড়${b.children ? `, ${b.children} শিশু` : ''}`,
    rooms.length ? `🛏 ${rooms.map((r) => `${esc(r.name)}${r.qty > 1 ? ` ×${r.qty}` : ''}`).join(', ')}` : '',
    Number(b.total) > 0 ? `💰 মোট <b>${money(Number(b.total))}</b>${Number(b.paid_amount) > 0 ? ` · পরিশোধ ${money(Number(b.paid_amount))}` : ''}` : '💰 দাম এখনো ঠিক হয়নি',
    pay ? `💳 পেমেন্ট জমা: ${money(Number(pay.amount))} ${esc(pay.method)}${pay.trx_id ? ` · TrxID <code>${esc(pay.trx_id)}</code>` : ''}` : Number(b.awaiting_payment) ? '⏳ গেস্ট এখন পেমেন্ট পেজে আছে (পেমেন্ট বাকি)' : '',
    b.customer_note ? `📝 ${esc(b.customer_note.slice(0, 300))}` : '',
    `🌐 ${esc(sourceLabel(b.source))}${b.creator ? ` · ${esc(b.creator)}` : ''}`,
  ];
  return lines.filter(Boolean).join('\n');
}

/**
 * Telegram message for one booking. Each try is claimed in the database first, so two processes never send it twice,
 * and a try that failed (network, wrong setting, restart) is repeated by sweepTelegram() until it goes through.
 */
export async function telegramBooking(id: number): Promise<boolean> {
  const s = await notifySettings();
  if (!s.telegram_enabled) return false;
  const x = await load(id);
  if (!x || x.b.status === 'cancelled') return false;
  if (x.b.created_by && !s.telegram_staff_bookings) {
    await execute('UPDATE bookings SET telegram_at = NOW() WHERE id = ? AND telegram_at IS NULL', [id]);
    return false;
  }
  const claim = await execute(
    `UPDATE bookings SET telegram_tries = telegram_tries + 1, telegram_try_at = NOW()
      WHERE id = ? AND telegram_at IS NULL AND telegram_tries < 8 AND (telegram_try_at IS NULL OR telegram_try_at < NOW() - INTERVAL 45 SECOND)`, [id]);
  if (!claim.affectedRows) return false;
  const r = await sendTelegram(telegramText(x), { text: 'ERP-এ খুলুন', url: `${siteUrl()}/erp/bookings/${id}` }).catch((e) => ({ sent: 0, error: (e as Error).message }));
  if (!r.sent) { console.error('telegram booking', id, r.error); return false; }
  await execute('UPDATE bookings SET telegram_at = NOW() WHERE id = ?', [id]);
  return true;
}

/** Bookings of the last day whose Telegram message has not gone out yet. Runs every minute and whenever an ERP page polls. */
let sweeping = 0;
export async function sweepTelegram() {
  if (Date.now() - sweeping < 20_000) return;
  sweeping = Date.now();
  const s = await notifySettings();
  if (!s.telegram_enabled) return;
  const rows = await query<{ id: number }>(
    `SELECT id FROM bookings WHERE telegram_at IS NULL AND telegram_tries < 8 AND status <> 'cancelled'
        AND created_at BETWEEN NOW() - INTERVAL 1 DAY AND NOW() - INTERVAL 5 SECOND ORDER BY id LIMIT 20`);
  for (const r of rows) await telegramBooking(r.id).catch((e) => console.error('telegram sweep', r.id, (e as Error).message));
}

/** Alert once: Telegram (if set up) and a push to every staff phone / computer that turned notifications on. */
export async function deliverBookingAlert(id: number): Promise<{ telegram: number; push: number } | null> {
  const out = { telegram: 0, push: 0 };
  const x = await load(id);
  if (!x || x.b.status === 'cancelled') return null;
  out.telegram = (await telegramBooking(id).catch((e) => { console.error('telegram booking', id, (e as Error).message); return false; })) ? 1 : 0;
  if (x.b.alerted_at) return out;
  const claim = await execute('UPDATE bookings SET alerted_at = NOW() WHERE id = ? AND alerted_at IS NULL', [id]);
  if (!claim.affectedRows) return out;
  const url = `/erp/bookings/${id}`;
  const staff = await query<{ id: number }>(
    `SELECT id FROM users WHERE is_active = 1 AND role IN (${ALERT_ROLES.map(() => '?').join(',')})${x.b.created_by ? ' AND id <> ?' : ''}`,
    [...ALERT_ROLES, ...(x.b.created_by ? [x.b.created_by] : [])]);
  const total = Number(x.b.total);
  out.push = (await pushTo(staff.map((u) => u.id), {
    title: `নতুন বুকিং${total > 0 ? ` · ${money(total)}` : ''}`,
    body: [x.b.name, x.b.item_title || x.b.destination, x.b.check_in ? day(x.b.check_in) : ''].filter(Boolean).join(' · '),
    url, tag: `booking-${id}`,
  }).catch(() => ({ sent: 0 }))).sent;
  return out;
}

/**
 * Called right after a booking row is made. Waits a moment so the room lines, payment and price are saved
 * (and a booking that is rolled back is skipped), then alerts. The server is a long-running Node process.
 */
export function queueBookingAlert(id: number) {
  const t = setTimeout(() => { deliverBookingAlert(id).catch((e) => console.error('booking alert', id, (e as Error).message)); }, 2500);
  t.unref?.();
}

/** A guest reported a payment (bKash / Nagad / bank TrxID) on the website: staff should verify it soon. */
export function queuePaymentAlert(bookingId: number, paymentId: number) {
  const t = setTimeout(async () => {
    try {
      const p = await queryOne<{ amount: string; method: string; trx_id: string | null; sender: string | null; proof_doc_id: number | null; invoice_no: string; name: string; phone: string; total: string; item: string | null }>(
        `SELECT p.amount, p.method, p.trx_id, p.sender, p.proof_doc_id, b.invoice_no, b.name, b.phone, b.total, COALESCE(b.item_title, b.destination) AS item
           FROM booking_payments p JOIN bookings b ON b.id = p.booking_id WHERE p.id = ? AND p.booking_id = ?`, [paymentId, bookingId]);
      if (!p) return;
      const url = `/erp/bookings/${bookingId}`;
      const s = await notifySettings();
      if (s.telegram_enabled) {
        await sendTelegram([
          `💳 <b>পেমেন্ট জমা হয়েছে</b> · ${esc(p.invoice_no)}`,
          `👤 ${esc(p.name)} · 📞 ${esc(p.phone)}`,
          p.item ? `🏷 ${esc(p.item)}` : '',
          `💰 ${money(Number(p.amount))} ${esc(p.method)}${Number(p.total) > 0 ? ` (মোট ${money(Number(p.total))})` : ''}`,
          p.trx_id ? `🔖 TrxID <code>${esc(p.trx_id)}</code>${p.sender ? ` · ${esc(p.sender)} থেকে` : ''}` : p.sender ? `📱 ${esc(p.sender)} থেকে` : '',
          p.proof_doc_id ? '🖼 পেমেন্টের স্ক্রিনশট দিয়েছে (ERP-এ দেখুন)' : '',
          'ERP-এ মিলিয়ে Verify করুন।',
        ].filter(Boolean).join('\n'), { text: 'ERP-এ খুলুন', url: `${siteUrl()}${url}` }).catch(() => {});
      }
      const staff = await query<{ id: number }>(`SELECT id FROM users WHERE is_active = 1 AND role IN (${ALERT_ROLES.map(() => '?').join(',')})`, ALERT_ROLES);
      await pushTo(staff.map((u) => u.id), { title: `পেমেন্ট জমা · ${money(Number(p.amount))} ${p.method}`, body: `${p.name} · ${p.invoice_no}${p.trx_id ? ` · TrxID ${p.trx_id}` : ''}`, url, tag: `payment-${paymentId}` }).catch(() => {});
    } catch (e) { console.error('payment alert', paymentId, (e as Error).message); }
  }, 1000);
  t.unref?.();
}

export type FeedItem = { id: number; invoice_no: string; name: string; item: string | null; total: number; check_in: string | null; source: string; created_at: string };

/**
 * New bookings this person has not been shown yet (not counting ones they entered themselves).
 * First use: start from now, so years of old bookings do not chime.
 */
export async function feedFor(userId: number): Promise<{ items: FeedItem[]; more: number }> {
  const me = await queryOne<{ notify_seen_id: number | null }>('SELECT notify_seen_id FROM users WHERE id = ?', [userId]);
  if (me?.notify_seen_id === null || me?.notify_seen_id === undefined) {
    await execute('UPDATE users SET notify_seen_id = (SELECT COALESCE(MAX(id), 0) FROM bookings) WHERE id = ?', [userId]);
    return { items: [], more: 0 };
  }
  const rows = await query<{ id: number; invoice_no: string; name: string; item_title: string | null; destination: string | null; total: string; check_in: string | null; source: string | null; created_at: string }>(
    `SELECT id, invoice_no, name, item_title, destination, total, DATE_FORMAT(check_in, '%Y-%m-%d') AS check_in, source, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at
       FROM bookings WHERE id > ? AND status <> 'cancelled' AND (created_by IS NULL OR created_by <> ?) AND created_at < NOW() - INTERVAL 2 SECOND
      ORDER BY id LIMIT 21`, [me.notify_seen_id, userId]);
  return {
    items: rows.slice(0, 20).map((r) => ({ id: r.id, invoice_no: r.invoice_no, name: r.name, item: r.item_title || r.destination, total: Number(r.total), check_in: r.check_in, source: sourceLabel(r.source), created_at: r.created_at })),
    more: rows.length > 20 ? 1 : 0,
  };
}

/** Mark bookings up to this id as shown (never moves backwards). */
export const markSeen = (userId: number, id: number) => execute('UPDATE users SET notify_seen_id = GREATEST(COALESCE(notify_seen_id, 0), ?) WHERE id = ?', [id, userId]);
