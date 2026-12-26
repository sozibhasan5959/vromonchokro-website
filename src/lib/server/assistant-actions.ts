import 'server-only';
import { execute, query, queryOne } from '../db';
import { lp, type Locale } from '../i18n';
import { getSettings } from '../repos/content';
import { cleanText } from './sanitize';
import { addBookingNote, createBooking, resolveBookable, type Bookable } from './bookings';
import { paySettings, startsAsDraft } from './booking-pay';
import { paymentAccounts, today, type AssistantSettings, type ChatState } from './assistant';

/**
 * The model asks for an action with a command line such as [[BOOKING {...}]]. Only the server acts on it, after
 * checking every field again: the model never writes to the database itself, and a guest typing a command does nothing.
 */
export type Action = { kind: 'BOOKING' | 'PAYMENT' | 'HANDOFF' | 'FLAG'; data: Record<string, unknown> };
const CMD = /\[\[\s*(BOOKING|PAYMENT|HANDOFF|FLAG)\b\s*(\{[\s\S]*?\})?\s*\]\]/g;

export function parseActions(text: string): { text: string; actions: Action[] } {
  const actions: Action[] = [];
  const cleaned = text.replace(CMD, (_m, kind: Action['kind'], json?: string) => {
    let data: Record<string, unknown> = {};
    if (json) { try { const v = JSON.parse(json); if (v && typeof v === 'object' && !Array.isArray(v)) data = v; } catch { /* keep empty */ } }
    actions.push({ kind, data });
    return '';
  });
  // Half-written commands (a model that forgot the closing brackets) are hidden as well.
  return { text: cleaned.replace(/\[\[\s*(BOOKING|PAYMENT|HANDOFF|FLAG)[^\n]*$/g, '').replace(/\n{3,}/g, '\n\n').trim(), actions };
}

/** Guests cannot smuggle commands in: brackets are taken out of what they type. */
export function cleanGuestText(s: string): string {
  return s.replace(/\[\[|\]\]/g, ' ');
}

export function normPhone(v: unknown): string | null {
  const p = String(v ?? '').replace(/[\s\-()]/g, '').replace(/^\+?880?(?=1)/, '0').replace(/^\+?88(?=01)/, '');
  return /^01[3-9]\d{8}$/.test(p) ? p : null;
}
const isoDate = (v: unknown) => { const s = String(v ?? '').trim(); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null; };

const PATH_TYPES: Record<string, string> = { tours: 'tour', 'domestic-tours': 'tour', 'international-tours': 'tour', 'offbeat-tours': 'tour', events: 'event', resorts: 'resort', houseboats: 'houseboat', visa: 'visa' };
/** "/bn/tours/sajek", "tours/sajek" or "tour:sajek" to the bookable item. */
export async function itemFromRef(ref: unknown, locale: Locale): Promise<Bookable | null> {
  const r = String(ref ?? '').trim();
  if (/^(tour|event|resort|houseboat|visa):/.test(r)) return resolveBookable(r, locale);
  let path = r;
  try { if (/^https?:/i.test(r)) path = new URL(r).pathname; } catch { /* not a URL */ }
  const parts = decodeURIComponent(path).split(/[?#]/)[0].split('/').filter(Boolean);
  if (parts[0] === 'bn' || parts[0] === 'en') parts.shift();
  const type = PATH_TYPES[parts[0]];
  if (!type || !parts[1]) return null;
  return resolveBookable(`${type}:${parts[1]}`, locale);
}

const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-IN')}`;

export type ChatRow = { id: number; chat_key: string; ip_hash: string | null; booking_id: number | null; guest_phone: string | null; guest_name: string | null; strikes: number };
type Ctx = { chat: ChatRow; locale: Locale; s: AssistantSettings; ip: string; ua: string };
export type ActionResult = { note: string; action: string };

/** What the model should know about the booking in this chat. */
export async function chatState(chat: { booking_id: number | null }): Promise<ChatState> {
  if (!chat.booking_id) return { booking: null };
  const b = await queryOne<{ invoice_no: string; total: string; paid_amount: string; status: string; awaiting_payment: number; pending: number }>(
    "SELECT invoice_no, total, paid_amount, status, awaiting_payment, (SELECT COUNT(*) FROM booking_payments p WHERE p.booking_id = b.id AND p.status = 'pending') AS pending FROM bookings b WHERE id = ?", [chat.booking_id]);
  if (!b) return { booking: null };
  const ps = paySettings((await getSettings()).booking);
  const total = Number(b.total || 0);
  return { booking: { invoice_no: b.invoice_no, total, advance: total ? Math.ceil((total * ps.advancePercent) / 100) : 0, paid: Number(b.paid_amount || 0), pending: Number(b.pending), status: b.status, awaiting: !!Number(b.awaiting_payment) } };
}

export async function runAction(a: Action, c: Ctx): Promise<ActionResult | null> {
  const en = c.locale === 'en';
  if (a.kind === 'FLAG') {
    await execute('UPDATE ai_chats SET strikes = strikes + 1, flag_reason = ? WHERE id = ?', [cleanText(String(a.data.reason || 'Flagged by the assistant'), 300), c.chat.id]);
    return { note: '', action: 'flag' };
  }

  if (a.kind === 'HANDOFF') {
    const phone = normPhone(a.data.phone) || c.chat.guest_phone;
    const name = cleanText(String(a.data.name || ''), 120) || c.chat.guest_name;
    await execute('UPDATE ai_chats SET needs_human = 1, handled_by = NULL, handled_at = NULL, handoff_reason = ?, guest_phone = ?, guest_name = ? WHERE id = ?',
      [cleanText(String(a.data.reason || 'Guest asked for a person'), 300), phone, name || null, c.chat.id]);
    const b = (await getSettings()).business as Record<string, string> | undefined;
    const hot = b?.phone_primary || '';
    return {
      action: 'handoff',
      note: phone
        ? (en ? `I have passed this chat to our team. Someone will call you on ${phone} during office hours.${hot ? ` For anything urgent call ${hot}.` : ''}`
          : `আপনার কথাগুলো আমাদের টিমের কাছে পাঠিয়ে দিয়েছি। অফিস চলাকালীন সময়ে ${phone} নম্বরে আপনাকে কল করা হবে।${hot ? ` জরুরি হলে ${hot} নম্বরে কল করুন।` : ''}`)
        : (en ? `I have passed this chat to our team. Please write your mobile number so they can call you${hot ? `, or call ${hot}` : ''}.`
          : `আপনার কথাগুলো আমাদের টিমের কাছে পাঠিয়ে দিয়েছি। আপনাকে কল করার জন্য আপনার মোবাইল নম্বরটি লিখে দিন${hot ? `, অথবা ${hot} নম্বরে কল করুন` : ''}।`),
    };
  }

  if (!c.s.booking) return null;

  if (a.kind === 'BOOKING') {
    if (c.chat.booking_id) {
      const st = await chatState(c.chat);
      return { action: 'booking-exists', note: en ? `A booking (${st.booking?.invoice_no}) is already made in this chat. For changes, our team will help.` : `এই চ্যাটে একটি বুকিং (${st.booking?.invoice_no}) আগেই করা হয়েছে। কোনো পরিবর্তন লাগলে আমাদের টিম সাহায্য করবে।` };
    }
    const problems: string[] = [];
    const item = await itemFromRef(a.data.item, c.locale);
    if (!item) problems.push(en ? 'which package or place you want' : 'কোন প্যাকেজ বা জায়গাটি নিতে চান');
    const name = cleanText(String(a.data.name || ''), 120);
    if (name.length < 3) problems.push(en ? 'your full name' : 'আপনার পুরো নাম');
    const phone = normPhone(a.data.phone);
    if (!phone) problems.push(en ? 'a valid Bangladeshi mobile number (01XXXXXXXXX)' : 'সঠিক মোবাইল নম্বর (01XXXXXXXXX)');
    const date = isoDate(a.data.date);
    const end = isoDate(a.data.end_date);
    if (item?.type !== 'visa' && (!date || date < today())) problems.push(en ? 'the travel date (today or later)' : 'ভ্রমণের তারিখ (আজ বা পরের কোনো দিন)');
    if (date && end && end <= date) problems.push(en ? 'a check-out date after the check-in date' : 'চেক-ইনের পরের একটি চেক-আউট তারিখ');
    const adults = Number(a.data.adults ?? 1);
    const children = Number(a.data.children ?? 0);
    if (!Number.isInteger(adults) || adults < 1 || adults > 200 || !Number.isInteger(children) || children < 0 || children > 100) problems.push(en ? 'the number of guests' : 'কতজন যাবেন');
    if (problems.length) {
      return { action: 'booking-missing', note: en ? `To make the booking I still need: ${problems.join(', ')}.` : `বুকিং করতে আরও দরকার: ${problems.join(', ')}।` };
    }
    // Limits: per network per day, and blocked phone numbers.
    const [{ n }] = await query<{ n: number }>("SELECT COUNT(*) AS n FROM ai_chats WHERE ip_hash = ? AND booking_id IS NOT NULL AND created_at > NOW() - INTERVAL 1 DAY", [c.chat.ip_hash]);
    if (Number(n) >= c.s.bookings_per_ip_day) {
      await execute('UPDATE ai_chats SET strikes = strikes + 1, flag_reason = ? WHERE id = ?', ['Too many chat bookings from one network', c.chat.id]);
      return { action: 'booking-limit', note: en ? 'Too many bookings were made from this connection today. Please call our hotline to book.' : 'আজ এই সংযোগ থেকে অনেকগুলো বুকিং করা হয়েছে। বুকিংয়ের জন্য অনুগ্রহ করে আমাদের হটলাইনে কল করুন।' };
    }
    const blocked = await queryOne("SELECT id FROM ai_blocks WHERE kind = 'phone' AND value = ? AND (expires_at IS NULL OR expires_at > NOW())", [phone]);
    if (blocked) return { action: 'blocked', note: en ? 'Sorry, I cannot take this booking here. Please call our hotline.' : 'দুঃখিত, এখানে এই বুকিংটি নেওয়া যাচ্ছে না। অনুগ্রহ করে হটলাইনে কল করুন।' };

    const note = cleanText(String(a.data.note || ''), 1000);
    const bk = await createBooking({
      item, name, phone: phone!, check_in: date || undefined, check_out: end || undefined, adults, children, rooms: null,
      customer_note: `Booked through the website AI chat (#${c.chat.id}).${note ? ` Guest wishes: ${note}` : ''}`,
      locale: c.locale, ip: c.ip, user_agent: c.ua, source: 'ai_assistant',
    } as Parameters<typeof createBooking>[0]);
    const row = await queryOne<{ total: string; token: string }>('SELECT total, token FROM bookings WHERE id = ?', [bk.id]);
    const total = Number(row?.total || 0);
    const ps = paySettings((await getSettings()).booking);
    if (total > 0 && await startsAsDraft(ps)) await execute('UPDATE bookings SET awaiting_payment = 1 WHERE id = ?', [bk.id]);
    await execute('UPDATE ai_chats SET booking_id = ?, guest_name = ?, guest_phone = ? WHERE id = ?', [bk.id, name, phone, c.chat.id]);
    await addBookingNote(bk.id, null, `Created by the AI assistant from website chat #${c.chat.id}. Check the details with the guest before confirming.`);

    const advance = total ? Math.ceil((total * ps.advancePercent) / 100) : 0;
    const accounts = await paymentAccounts(c.locale);
    const link = lp(c.locale, `/booking/${row?.token}`);
    const pay = accounts.map((x) => `- ${x.title}: ${x.details}`).join('\n');
    const money = total
      ? (en ? `Estimated total ${tk(total)} (starting price; staff confirm the final price). Suggested advance: ${tk(advance)} (you can send any amount that suits you).` : `আনুমানিক মোট ${tk(total)} (শুরুর দাম; চূড়ান্ত দাম স্টাফ জানাবেন)। প্রস্তাবিত অগ্রিম: ${tk(advance)} (সুবিধামতো যেকোনো পরিমাণ দিতে পারেন)।`)
      : (en ? 'Our team will tell you the price by phone.' : 'দাম আমাদের টিম ফোনে জানিয়ে দেবে।');
    return {
      action: 'booking',
      note: en
        ? `Booking request created: ${bk.invoice_no} for ${item!.title}.\n${money}${accounts.length && total ? `\nSend the advance (Send Money) to:\n${pay}\nThen write here the method, the transaction ID (TrxID), the amount and the number you paid from.` : ''}\nYour booking page: ${link}\nOur team checks the payment and confirms by phone.`
        : `বুকিং রিকোয়েস্ট তৈরি হয়েছে: ${bk.invoice_no}, ${item!.title}।\n${money}${accounts.length && total ? `\nঅগ্রিম পাঠান (Send Money):\n${pay}\nপাঠানোর পর এখানে লিখুন: কোন মাধ্যমে, ট্রানজ্যাকশন আইডি (TrxID), টাকার পরিমাণ এবং যে নম্বর থেকে পাঠিয়েছেন।` : ''}\nআপনার বুকিং পেজ: ${link}\nআমাদের টিম পেমেন্ট যাচাই করে ফোনে কনফার্ম করবে।`,
    };
  }

  if (a.kind === 'PAYMENT') {
    if (!c.chat.booking_id) return { action: 'payment-nobooking', note: en ? 'Please make the booking first; then send the payment.' : 'আগে বুকিংটি করে নিন, তারপর পেমেন্ট পাঠান।' };
    const b = await queryOne<{ id: number; total: string; token: string; status: string; invoice_no: string }>('SELECT id, total, token, status, invoice_no FROM bookings WHERE id = ?', [c.chat.booking_id]);
    if (!b || b.status === 'cancelled') return { action: 'payment-nobooking', note: en ? 'This booking is no longer open. Please call our hotline.' : 'এই বুকিংটি আর চালু নেই। অনুগ্রহ করে হটলাইনে কল করুন।' };
    const accounts = await paymentAccounts(c.locale);
    const method = accounts.find((x) => x.code === String(a.data.method || '').toLowerCase().trim()) || (accounts.length === 1 ? accounts[0] : null);
    const trx = String(a.data.trx_id || '').trim().toUpperCase();
    const amount = Math.round(Number(a.data.amount) * 100) / 100;
    const sender = normPhone(a.data.sender);
    const problems: string[] = [];
    if (!method) problems.push(en ? `the method (${accounts.map((x) => x.title).join(' / ')})` : `কোন মাধ্যমে পাঠিয়েছেন (${accounts.map((x) => x.title).join(' / ')})`);
    if (!/^[A-Z0-9]{6,30}$/.test(trx)) problems.push(en ? 'the transaction ID (TrxID) exactly as in the SMS' : 'SMS-এ যেমন আছে ঠিক তেমন ট্রানজ্যাকশন আইডি (TrxID)');
    const total = Number(b.total || 0);
    if (!(amount > 0) || amount > (total > 0 ? total * 1.2 : 2_000_000)) problems.push(en ? 'the amount you sent' : 'কত টাকা পাঠিয়েছেন');
    if (problems.length) return { action: 'payment-missing', note: en ? `To pass your payment to our team I need: ${problems.join(', ')}.` : `পেমেন্টটি টিমের কাছে পাঠাতে দরকার: ${problems.join(', ')}।` };
    const used = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM booking_payments WHERE method = ? AND trx_id = ? AND status IN ('pending','verified')", [method!.code, trx]);
    if (Number(used?.n)) {
      await execute('UPDATE ai_chats SET strikes = strikes + 1, flag_reason = ? WHERE id = ?', ['Transaction ID already used', c.chat.id]);
      return { action: 'payment-used', note: en ? 'This transaction ID was already used for a payment. Please check it again.' : 'এই ট্রানজ্যাকশন আইডি দিয়ে আগেই একটি পেমেন্ট জমা হয়েছে। অনুগ্রহ করে আবার মিলিয়ে দেখুন।' };
    }
    const pend = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM booking_payments WHERE booking_id = ? AND status = 'pending'", [b.id]);
    if (Number(pend?.n) >= 3) return { action: 'payment-limit', note: en ? 'Several payments are already waiting for our team to check. They will call you soon.' : 'কয়েকটি পেমেন্ট ইতিমধ্যে যাচাইয়ের অপেক্ষায় আছে। আমাদের টিম শীঘ্রই কল করবে।' };
    await execute(
      "INSERT INTO booking_payments (booking_id, amount, method, channel, status, trx_id, sender, note, submitted_by) VALUES (?, ?, ?, 'manual', 'pending', ?, ?, ?, 'customer')",
      [b.id, amount, method!.code, trx, sender, `Reported in the website AI chat #${c.chat.id}`]);
    await execute('UPDATE bookings SET awaiting_payment = 0 WHERE id = ?', [b.id]);
    await addBookingNote(b.id, null, `AI assistant: guest reported ${method!.code} payment ${tk(amount)}, TrxID ${trx}. Verify before confirming.`);
    const link = lp(c.locale, `/booking/${b.token}`);
    return {
      action: 'payment',
      note: en
        ? `Thank you! Payment of ${tk(amount)} by ${method!.title} (TrxID ${trx}) is sent to our team for checking. Your booking ${b.invoice_no} is pending; we will confirm by phone after checking. Status: ${link}`
        : `ধন্যবাদ! ${method!.title}-এ ${tk(amount)} পেমেন্ট (TrxID ${trx}) যাচাইয়ের জন্য টিমের কাছে পাঠানো হয়েছে। আপনার বুকিং ${b.invoice_no} এখন পেন্ডিং; যাচাইয়ের পর ফোনে কনফার্ম করা হবে। স্ট্যাটাস: ${link}`,
    };
  }
  return null;
}
