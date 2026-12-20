import crypto from 'node:crypto';
import { z } from 'zod';
import { execute, query, queryOne } from '@/lib/db';
import { handle, HttpError, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { getSettings } from '@/lib/repos/content';
import { cleanText } from '@/lib/server/sanitize';
import { userAgent } from '@/lib/server/request';
import { assistantSettings, buildContext, chatWithFailover, systemPrompt, type ChatTurn } from '@/lib/server/assistant';
import { chatState, cleanGuestText, normPhone, parseActions, runAction, type ChatRow } from '@/lib/server/assistant-actions';

const schema = z.object({
  message: z.string().trim().min(1).max(600),
  chat: z.string().regex(/^[a-f0-9]{32}$/).optional(),
  locale: z.enum(['bn', 'en']).default('bn'),
  page: z.string().max(300).optional(),
});

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Website chat. The conversation history is read from our own database (never trusted from the browser),
 * the website data is added as context, and the providers are tried in order until one answers.
 * Abuse is stopped before any provider is called, so tricksters cannot use up the free limits.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const ip = await publicFormGuard('assistant', 20);
    const p = schema.safeParse(await req.json().catch(() => ({})));
    if (!p.success) throw new HttpError(422, 'formError');
    const { locale } = p.data;
    const en = locale === 'en';
    const settings = await getSettings();
    const s = assistantSettings((settings as Record<string, unknown> as { assistant?: Record<string, unknown> }).assistant);
    if (!s.enabled) throw new HttpError(404, 'Not found');
    const biz = (settings.business || {}) as Record<string, string>;
    const hot = biz.phone_primary || '';
    const ipHash = crypto.createHash('sha256').update(`vc-ai:${ip}`).digest('hex');

    let chat = p.data.chat ? await queryOne<ChatRow & { messages: number }>('SELECT id, chat_key, ip_hash, messages, booking_id, guest_phone, guest_name, strikes FROM ai_chats WHERE chat_key = ?', [p.data.chat]) : null;
    if (!chat) {
      // A network that opens chat after chat is not a guest.
      const [{ n }] = await query<{ n: number }>('SELECT COUNT(*) AS n FROM ai_chats WHERE ip_hash = ? AND created_at > NOW() - INTERVAL 1 DAY', [ipHash]);
      if (Number(n) >= 30) throw new HttpError(429, 'tooMany');
      const key = crypto.randomBytes(16).toString('hex');
      const r = await execute('INSERT INTO ai_chats (chat_key, ip_hash, locale, page) VALUES (?, ?, ?, ?)', [key, ipHash, locale, p.data.page ? cleanText(p.data.page, 300) : null]);
      chat = { id: r.insertId, chat_key: key, ip_hash: ipHash, messages: 0, booking_id: null, guest_phone: null, guest_name: null, strikes: 0 };
    }

    const clean = cleanText(cleanGuestText(p.data.message), 600);
    const reply = async (text: string, action: string | null, provider = 'system', extra: Record<string, unknown> = {}) => {
      await execute("INSERT INTO ai_messages (chat_id, role, content, provider, action) VALUES (?, 'assistant', ?, ?, ?)", [chat!.id, text, provider, action]);
      await execute('UPDATE ai_chats SET messages = messages + 2 WHERE id = ?', [chat!.id]);
      return json({ ok: true, chat: chat!.chat_key, reply: text, ...extra });
    };

    // 1. Blocked network, chat or phone: no provider call at all.
    const block = await queryOne<{ id: number }>(
      `SELECT id FROM ai_blocks WHERE (expires_at IS NULL OR expires_at > NOW())
         AND ((kind = 'ip' AND value = ?) OR (kind = 'chat' AND value = ?) OR (kind = 'phone' AND value = ?)) LIMIT 1`,
      [ipHash, chat.chat_key, chat.guest_phone || normPhone(clean) || '-']);
    if (block) {
      await execute("INSERT INTO ai_messages (chat_id, role, content, action) VALUES (?, 'user', ?, 'blocked')", [chat.id, clean]);
      return reply(en ? `Sorry, the chat is not available for you right now. Please call ${hot || 'our hotline'}.` : `দুঃখিত, এই মুহূর্তে আপনার জন্য চ্যাট চালু নেই। অনুগ্রহ করে ${hot || 'হটলাইনে'} কল করুন।`, 'blocked', 'system', { blocked: true });
    }
    // 2. Limits per chat and per network per day.
    if (chat.messages >= s.max_per_chat * 2) throw new HttpError(429, 'tooMany');
    const [{ n: today }] = await query<{ n: number }>(
      "SELECT COUNT(*) AS n FROM ai_messages m JOIN ai_chats c ON c.id = m.chat_id WHERE c.ip_hash = ? AND m.role = 'user' AND m.created_at > NOW() - INTERVAL 1 DAY", [ipHash]);
    if (Number(today) >= s.max_per_ip_day) throw new HttpError(429, 'tooMany');

    const history = (await query<{ role: 'user' | 'assistant'; content: string }>('SELECT role, content FROM ai_messages WHERE chat_id = ? ORDER BY id DESC LIMIT 12', [chat.id])).reverse();
    await execute("INSERT INTO ai_messages (chat_id, role, content) VALUES (?, 'user', ?)", [chat.id, clean]);
    const phoneInText = normPhone(clean.match(/(\+?88)?01[3-9][\d\s-]{8,11}/)?.[0]);
    if (phoneInText && !chat.guest_phone) { await execute('UPDATE ai_chats SET guest_phone = ? WHERE id = ?', [phoneInText, chat.id]); chat.guest_phone = phoneInText; }

    // 3. The same question again and again: answer from here, count a strike, block after too many.
    const same = history.filter((h) => h.role === 'user' && norm(h.content) === norm(clean) && norm(clean).length > 0).length;
    if (same >= 2) {
      const strikes = chat.strikes + 1;
      await execute('UPDATE ai_chats SET strikes = ?, flag_reason = ? WHERE id = ?', [strikes, 'Repeats the same message', chat.id]);
      if (strikes >= s.strikes_to_block) await autoBlock(ipHash, chat.id, s.block_hours, 'Kept repeating the same message');
      return reply(en ? 'You have asked this already; please see my answer above. For anything else, ask me or call us.' : 'এই প্রশ্নটি আগেই করেছেন, উপরের উত্তরটি দেখুন। অন্য কিছু জানতে চাইলে লিখুন অথবা আমাদের কল করুন।', 'repeat');
    }

    const lastQuestions = [...history.filter((h) => h.role === 'user').slice(-2).map((h) => h.content), clean].join(' ');
    const [context, state] = await Promise.all([buildContext(lastQuestions, locale), chatState(chat)]);
    const turns: ChatTurn[] = [{ role: 'system', content: systemPrompt(s, locale, context, state) }, ...history.map((h) => ({ role: h.role, content: h.content.slice(0, 1500) })), { role: 'user', content: clean }];
    const r = await chatWithFailover(turns);

    if (!r.text) {
      console.error('assistant: no provider answered', (r as { errors: string[] }).errors.join(' | '));
      return reply(en ? `Sorry, I cannot answer right now. Please call ${hot || 'our hotline'} or message us on WhatsApp.` : `দুঃখিত, এই মুহূর্তে উত্তর দিতে পারছি না। অনুগ্রহ করে ${hot || 'হটলাইনে'} কল করুন অথবা WhatsApp-এ মেসেজ দিন।`, null, 'fallback', { fallback: true });
    }
    const { text, actions } = parseActions(r.text);
    const ua = await userAgent();
    const notes: string[] = [];
    let action = null as string | null;
    for (const a of actions.slice(0, 2)) {
      const res = await runAction(a, { chat, locale, s, ip, ua }).catch((e) => { console.error('assistant action', a.kind, e); return { note: '', action: 'error' }; });
      if (!res) continue;
      action = res.action;
      if (res.note) notes.push(res.note);
      if (res.action === 'booking') chat = { ...chat, ...(await queryOne<ChatRow & { messages: number }>('SELECT id, chat_key, ip_hash, messages, booking_id, guest_phone, guest_name, strikes FROM ai_chats WHERE id = ?', [chat.id]))! };
    }
    if (action === 'flag' || action === 'booking-limit' || action === 'payment-used') {
      const row = await queryOne<{ strikes: number }>('SELECT strikes FROM ai_chats WHERE id = ?', [chat.id]);
      if (Number(row?.strikes) >= s.strikes_to_block) await autoBlock(ipHash, chat.id, s.block_hours, 'Flagged by the assistant too many times');
    }
    // When a booking was made, the server's message replaces anything the model said about it.
    const visible = action === 'booking' ? notes.join('\n\n') : [text, ...notes].filter(Boolean).join('\n\n');
    return reply(visible || (en ? 'Sorry, could you say that again?' : 'দুঃখিত, আবার একটু বলবেন?'), action, (r as { provider: string }).provider);
  });
}

async function autoBlock(ipHash: string, chatId: number, hours: number, reason: string) {
  await execute(
    `INSERT INTO ai_blocks (kind, value, reason, auto, expires_at) VALUES ('ip', ?, ?, 1, NOW() + INTERVAL ? HOUR)
     ON DUPLICATE KEY UPDATE reason = VALUES(reason), auto = 1, expires_at = VALUES(expires_at)`, [ipHash, `${reason} (chat #${chatId})`, hours]);
}
