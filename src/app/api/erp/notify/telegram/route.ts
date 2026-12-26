import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { execute } from '@/lib/db';
import { BOT_ID_AS_CHAT, botIdOf, botToken, notifySettings, parseChatIds, recentChats, removeToken, saveToken, sendTelegram, TelegramError } from '@/lib/server/telegram';
import { siteUrl } from '@/lib/seo';
import { encryptionReady } from '@/lib/server/secret-box';

/**
 * Telegram booking alerts (admins). The token is checked with Telegram and saved sealed; it is never sent back.
 * POST { action: 'token', token } | { action: 'removeToken' } | { action: 'save', enabled, chat_ids, staff_bookings }
 *      | { action: 'chats' } (who wrote to the bot) | { action: 'test' }
 */
export function GET(req: Request) {
  return handle(async () => {
    await adminGuard(req, can.manageSettings);
    const s = await notifySettings();
    const token = await botToken();
    return json({ ...s, has_token: !!token, bot_id: botIdOf(token), encryption: encryptionReady() });
  });
}

/** Turning alerts on starts from now: bookings already in the ERP are not sent. */
const skipOldBookings = () => execute('UPDATE bookings SET telegram_at = NOW() WHERE telegram_at IS NULL');

export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageSettings);
    const b = await readJson(req);
    try {
      switch (b.action) {
        case 'token': {
          if (!encryptionReady()) throw new HttpError(422, 'The server has no encryption key, so the token cannot be stored safely. Set PAYMENT_ENCRYPTION_KEY in the hosting panel.');
          const name = await saveToken(String(b.token || ''), user.id);
          await logActivity(user.id, 'update', 'telegram', 'token');
          return json({ ok: true, bot: name });
        }
        case 'removeToken':
          await removeToken();
          await logActivity(user.id, 'delete', 'telegram', 'token');
          return json({ ok: true });
        case 'save': {
          const ids = parseChatIds(String(b.chat_ids || ''));
          const enabled = !!b.enabled;
          const was = await notifySettings();
          if (enabled && !(await botToken())) throw new HttpError(422, 'Save the bot token first.');
          if (enabled && !ids.length) throw new HttpError(422, 'Add at least one chat id (use "Find chat id").');
          if (String(b.chat_ids || '').trim() && !ids.length) throw new HttpError(422, 'Chat ids are numbers like 123456789 or -1001234567890, or @channelname.');
          if (ids.includes(botIdOf(await botToken()) || '-')) throw new HttpError(422, BOT_ID_AS_CHAT);
          await execute('UPDATE notify_settings SET telegram_enabled = ?, telegram_chat_ids = ?, telegram_staff_bookings = ?, updated_by = ? WHERE id = 1',
            [enabled ? 1 : 0, ids.join(', ') || null, b.staff_bookings === false ? 0 : 1, user.id]);
          if (enabled && !was.telegram_enabled) await skipOldBookings();
          await logActivity(user.id, 'update', 'telegram', 'settings');
          return json({ ok: true, chat_ids: ids });
        }
        case 'chats':
          return json({ chats: await recentChats() });
        case 'test': {
          const ids = b.chat_ids ? parseChatIds(String(b.chat_ids)) : undefined;
          if (b.chat_ids && !ids?.length) throw new HttpError(422, 'Chat ids are numbers like 123456789 or -1001234567890, or @channelname.');
          if (ids?.includes(botIdOf(await botToken()) || '-')) throw new HttpError(422, BOT_ID_AS_CHAT);
          const r = await sendTelegram('✅ <b>ভ্রমণচক্র ERP</b>\nটেলিগ্রাম নোটিফিকেশন ঠিকমতো কাজ করছে। নতুন বুকিং এলে এই চ্যাটে সাথে সাথে মেসেজ আসবে।', { text: 'ERP-এ খুলুন', url: `${siteUrl()}/erp/bookings` }, ids);
          if (!r.sent) throw new HttpError(422, r.error || 'Not sent');
          // The test reached these chats, so bookings go there from now on: no separate Save to forget.
          if (ids?.length && !r.error) {
            const was = await notifySettings();
            await execute('UPDATE notify_settings SET telegram_enabled = 1, telegram_chat_ids = ?, updated_by = ? WHERE id = 1', [ids.join(', '), user.id]);
            if (!was.telegram_enabled) await skipOldBookings();
            await logActivity(user.id, 'update', 'telegram', 'test ok, turned on');
          }
          return json({ ok: true, sent: r.sent, warning: r.error });
        }
        default: throw new HttpError(400, 'Unknown action');
      }
    } catch (e) {
      if (e instanceof TelegramError) throw new HttpError(422, e.message);
      throw e;
    }
  });
}
