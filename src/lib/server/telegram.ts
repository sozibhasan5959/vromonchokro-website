import 'server-only';
import { execute, queryOne } from '@/lib/db';
import { open, seal } from './secret-box';

/**
 * Telegram bot for booking alerts. Staff make a bot with @BotFather, paste its token in ERP > Notifications
 * (sealed in app_secrets, never sent back to the browser) and pick the chat(s) that get the alerts.
 */
const API = () => (process.env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/$/, '');
const TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/;

export class TelegramError extends Error {}

export type NotifySettings = {
  telegram_enabled: number; telegram_chat_ids: string | null; telegram_staff_bookings: number; telegram_bot_name: string | null;
  telegram_last_ok_at: string | null; telegram_last_error: string | null;
};

export async function notifySettings(): Promise<NotifySettings> {
  const row = await queryOne<NotifySettings>('SELECT * FROM notify_settings WHERE id = 1').catch(() => null);
  return row || { telegram_enabled: 0, telegram_chat_ids: null, telegram_staff_bookings: 1, telegram_bot_name: null, telegram_last_ok_at: null, telegram_last_error: null };
}

/** The bot's own id is the number before ':' in its token. Telegram never lets a bot message itself. */
export const botIdOf = (token: string | null | undefined) => (token ? token.split(':')[0] : null);
export const BOT_ID_AS_CHAT = 'This chat id is the bot\'s own id (the number before ":" in the token), and a bot cannot message itself. '
  + 'Use your own id: open the bot in Telegram, press Start, then press "Find chat id". '
  + '(এটা বটের নিজের আইডি। টেলিগ্রামে বটটা খুলে Start চাপুন, তারপর "Find chat id" চাপুন।)';

export async function botToken(): Promise<string | null> {
  const row = await queryOne<{ sealed: string }>("SELECT sealed FROM app_secrets WHERE name = 'telegram_bot'").catch(() => null);
  return open(row?.sealed)?.token || null;
}

/** Chat ids as typed: numbers (a person, or a group / channel starting with -100) or @channelname. */
export function parseChatIds(raw: string | null | undefined): string[] {
  return [...new Set(String(raw || '').split(/[\s,;]+/).map((x) => x.trim()).filter((x) => /^-?\d{3,20}$/.test(x) || /^@[A-Za-z0-9_]{4,64}$/.test(x)))].slice(0, 10);
}

async function call<T>(token: string, method: string, body?: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API()}/bot${token}/${method}`, {
      method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(12_000), cache: 'no-store',
    });
  } catch {
    throw new TelegramError('Could not reach Telegram. Check the server\'s internet connection and try again.');
  }
  const data = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string } | null;
  if (!data?.ok) {
    const d = data?.description || `HTTP ${res.status}`;
    if (res.status === 401) throw new TelegramError('Telegram says the bot token is wrong (Unauthorized). Copy it again from @BotFather.');
    if (/can't send messages to (the )?bots?|bots can't send messages to bots/i.test(d)) throw new TelegramError(BOT_ID_AS_CHAT);
    if (/webhook is active/i.test(d)) throw new TelegramError('WEBHOOK_ACTIVE');
    if (/chat not found/i.test(d)) throw new TelegramError('Chat not found: open the bot in Telegram and press Start (or add it to the group), then try again.');
    if (/bot was blocked/i.test(d)) throw new TelegramError('This person blocked the bot. Unblock it in Telegram and press Start.');
    if (/not enough rights|have no rights/i.test(d)) throw new TelegramError('The bot may not post in this channel. Make it an admin of the channel.');
    throw new TelegramError(`Telegram: ${d}`);
  }
  return data.result as T;
}

/** Check a token with Telegram and save it (sealed). Returns the bot's @username. */
export async function saveToken(token: string, userId: number): Promise<string> {
  const t = token.trim();
  if (!TOKEN_RE.test(t)) throw new TelegramError('This is not a bot token. It looks like 123456789:AAH… and comes from @BotFather.');
  const me = await call<{ username: string; first_name: string }>(t, 'getMe');
  await execute(
    "INSERT INTO app_secrets (name, sealed, meta, updated_by) VALUES ('telegram_bot', ?, ?, ?) ON DUPLICATE KEY UPDATE sealed = VALUES(sealed), meta = VALUES(meta), updated_by = VALUES(updated_by)",
    [seal({ token: t }), JSON.stringify({ username: me.username }), userId]);
  await execute('UPDATE notify_settings SET telegram_bot_name = ?, telegram_last_error = NULL, updated_by = ? WHERE id = 1', [me.username, userId]);
  return me.username;
}

export async function removeToken() {
  await execute("DELETE FROM app_secrets WHERE name = 'telegram_bot'");
  await execute('UPDATE notify_settings SET telegram_enabled = 0, telegram_bot_name = NULL WHERE id = 1');
}

/** Chats that wrote to the bot (or added it) recently: how staff find their chat id without other tools. */
export async function recentChats(): Promise<{ id: string; title: string; type: string }[]> {
  const token = await botToken();
  if (!token) throw new TelegramError('Save the bot token first.');
  type Upd = { message?: { chat: Chat }; channel_post?: { chat: Chat }; my_chat_member?: { chat: Chat }; edited_message?: { chat: Chat } };
  type Chat = { id: number; type: string; title?: string; first_name?: string; last_name?: string; username?: string };
  const ask = () => call<Upd[]>(token, 'getUpdates', { limit: 100, allowed_updates: ['message', 'channel_post', 'my_chat_member'] });
  let ups: Upd[];
  try { ups = await ask(); } catch (e) {
    // A bot used by another tool before may have a webhook, which blocks getUpdates. We only send, so remove it.
    if ((e as Error).message !== 'WEBHOOK_ACTIVE') throw e;
    await call(token, 'deleteWebhook', { drop_pending_updates: false });
    ups = await ask();
  }
  const self = botIdOf(token);
  const out = new Map<string, { id: string; title: string; type: string }>();
  for (const u of ups) {
    const c = u.message?.chat || u.channel_post?.chat || u.my_chat_member?.chat || u.edited_message?.chat;
    if (!c || String(c.id) === self) continue;
    const title = c.title || [c.first_name, c.last_name].filter(Boolean).join(' ') || (c.username ? `@${c.username}` : String(c.id));
    out.set(String(c.id), { id: String(c.id), title, type: c.type });
  }
  return [...out.values()].reverse();
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export { esc as tgEscape };

/** Send one message to every chat. Returns how many chats got it; the last error is kept for the ERP page. */
export async function sendTelegram(html: string, button?: { text: string; url: string }, chatIds?: string[]): Promise<{ sent: number; error: string | null }> {
  const token = await botToken();
  if (!token) return { sent: 0, error: 'No bot token saved.' };
  const ids = chatIds || parseChatIds((await notifySettings()).telegram_chat_ids);
  if (!ids.length) return { sent: 0, error: 'No chat id saved.' };
  let sent = 0;
  let error: string | null = null;
  for (const chat_id of ids) {
    if (chat_id === botIdOf(token)) { error = BOT_ID_AS_CHAT; continue; }
    const body: Record<string, unknown> = { chat_id, text: html, parse_mode: 'HTML', disable_web_page_preview: true };
    // Telegram only accepts public https links on buttons.
    if (button && /^https:\/\//.test(button.url) && !/localhost|127\.0\.0\.1/.test(button.url)) body.reply_markup = { inline_keyboard: [[{ text: button.text, url: button.url }]] };
    let failed: string | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try { await call(token, 'sendMessage', body); sent++; failed = null; break; } catch (e) {
        failed = (e as Error).message;
        // A message must never be lost over its looks: refused button or formatting → send it plain.
        if (/button|url|parse|entit/i.test(failed)) {
          delete body.reply_markup; delete body.parse_mode;
          body.text = html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') + (button ? `\n${button.url}` : '');
          continue;
        }
        if (e instanceof TelegramError && !/reach Telegram/.test(failed)) break;
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
    if (failed) error = failed;
  }
  await execute(`UPDATE notify_settings SET ${sent ? 'telegram_last_ok_at = NOW(), ' : ''}telegram_last_error = ? WHERE id = 1`, [error ? error.slice(0, 500) : null]).catch(() => {});
  return { sent, error };
}
