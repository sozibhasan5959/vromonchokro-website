import crypto from 'node:crypto';
import { z } from 'zod';
import { execute, query, queryOne } from '@/lib/db';
import { handle, HttpError, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { getSettings } from '@/lib/repos/content';
import { cleanText } from '@/lib/server/sanitize';
import { assistantSettings, buildContext, chatWithFailover, systemPrompt, type ChatTurn } from '@/lib/server/assistant';

const schema = z.object({
  message: z.string().trim().min(1).max(600),
  chat: z.string().regex(/^[a-f0-9]{32}$/).optional(),
  locale: z.enum(['bn', 'en']).default('bn'),
  page: z.string().max(300).optional(),
});

/**
 * Website chat. The conversation history is read from our own database (never trusted from the browser),
 * the website data is added as context, and the providers are tried in order until one answers.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const ip = await publicFormGuard('assistant', 20);
    const p = schema.safeParse(await req.json().catch(() => ({})));
    if (!p.success) throw new HttpError(422, 'formError');
    const { message, locale } = p.data;
    const settings = await getSettings();
    const s = assistantSettings((settings as Record<string, unknown> as { assistant?: Record<string, unknown> }).assistant);
    if (!s.enabled) throw new HttpError(404, 'Not found');

    let chat = p.data.chat ? await queryOne<{ id: number; chat_key: string; messages: number }>('SELECT id, chat_key, messages FROM ai_chats WHERE chat_key = ?', [p.data.chat]) : null;
    if (!chat) {
      const key = crypto.randomBytes(16).toString('hex');
      const ipHash = crypto.createHash('sha256').update(`vc-ai:${ip}`).digest('hex');
      const r = await execute('INSERT INTO ai_chats (chat_key, ip_hash, locale, page) VALUES (?, ?, ?, ?)', [key, ipHash, locale, p.data.page ? cleanText(p.data.page, 300) : null]);
      chat = { id: r.insertId, chat_key: key, messages: 0 };
    }
    if (chat.messages >= 60) throw new HttpError(429, 'tooMany');

    const history = (await query<{ role: 'user' | 'assistant'; content: string }>('SELECT role, content FROM ai_messages WHERE chat_id = ? ORDER BY id DESC LIMIT 10', [chat.id])).reverse();
    const clean = cleanText(message, 600);
    await execute("INSERT INTO ai_messages (chat_id, role, content) VALUES (?, 'user', ?)", [chat.id, clean]);

    const lastQuestions = [...history.filter((h) => h.role === 'user').slice(-2).map((h) => h.content), clean].join(' ');
    const context = await buildContext(lastQuestions, locale);
    const turns: ChatTurn[] = [{ role: 'system', content: systemPrompt(s, locale, context) }, ...history.map((h) => ({ role: h.role, content: h.content.slice(0, 1500) })), { role: 'user', content: clean }];
    const r = await chatWithFailover(turns);

    const b = (settings.business || {}) as Record<string, string>;
    const reply = r.text ?? (locale === 'en'
      ? `Sorry, I cannot answer right now. Please call ${b.phone_primary || 'our hotline'} or message us on WhatsApp.`
      : `দুঃখিত, এই মুহূর্তে উত্তর দিতে পারছি না। অনুগ্রহ করে ${b.phone_primary || 'হটলাইনে'} কল করুন অথবা WhatsApp-এ মেসেজ দিন।`);
    await execute("INSERT INTO ai_messages (chat_id, role, content, provider) VALUES (?, 'assistant', ?, ?)", [chat.id, reply, r.text ? (r as { provider: string }).provider : 'fallback']);
    await execute('UPDATE ai_chats SET messages = messages + 2 WHERE id = ?', [chat.id]);
    if (!r.text) console.error('assistant: no provider answered', (r as { errors: string[] }).errors.join(' | '));
    return json({ ok: true, chat: chat.chat_key, reply, fallback: !r.text });
  });
}
