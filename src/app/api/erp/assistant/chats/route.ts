import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { cleanText } from '@/lib/server/sanitize';
import { normPhone } from '@/lib/server/assistant-actions';

const int = (v: unknown, min: number, max: number) => { const n = Number(v); return Number.isInteger(n) && n >= min && n <= max ? n : null; };

/** Staff working on AI chats: mark handed-over chats as handled, block or unblock guests. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageEnquiries);
    const b = await readJson(req);
    const id = int(b.id, 1, 2 ** 31);
    const chat = id ? await queryOne<{ id: number; chat_key: string; ip_hash: string | null; guest_phone: string | null }>('SELECT id, chat_key, ip_hash, guest_phone FROM ai_chats WHERE id = ?', [id]) : null;
    switch (b.action) {
      case 'handled':
        if (!chat) throw new HttpError(404, 'Not found');
        await execute('UPDATE ai_chats SET needs_human = 0, handled_by = ?, handled_at = NOW() WHERE id = ?', [user.id, chat.id]);
        break;
      case 'reopen':
        if (!chat) throw new HttpError(404, 'Not found');
        await execute('UPDATE ai_chats SET needs_human = 1, handled_by = NULL, handled_at = NULL WHERE id = ?', [chat.id]);
        break;
      case 'clear-strikes':
        if (!chat) throw new HttpError(404, 'Not found');
        await execute('UPDATE ai_chats SET strikes = 0, flag_reason = NULL WHERE id = ?', [chat.id]);
        break;
      case 'block': {
        if (!chat) throw new HttpError(404, 'Not found');
        const kind = ['ip', 'phone', 'chat'].includes(b.kind) ? (b.kind as 'ip' | 'phone' | 'chat') : null;
        if (!kind) throw new HttpError(422, 'Choose what to block');
        const value = kind === 'ip' ? chat.ip_hash : kind === 'chat' ? chat.chat_key : normPhone(b.phone) || chat.guest_phone;
        if (!value) throw new HttpError(422, kind === 'phone' ? 'This chat has no phone number' : 'Nothing to block');
        const hours = int(b.hours, 0, 24 * 365) ?? 0; // 0 = until unblocked
        await execute(
          `INSERT INTO ai_blocks (kind, value, reason, auto, created_by, expires_at) VALUES (?, ?, ?, 0, ?, ${hours ? 'NOW() + INTERVAL ? HOUR' : 'NULL'})
           ON DUPLICATE KEY UPDATE reason = VALUES(reason), auto = 0, created_by = VALUES(created_by), expires_at = VALUES(expires_at)`,
          [kind, value, `${cleanText(b.reason || '', 250) || 'Blocked by staff'} (chat #${chat.id})`, user.id, ...(hours ? [hours] : [])]);
        break;
      }
      case 'unblock': {
        const bid = int(b.block_id, 1, 2 ** 31);
        if (!bid) throw new HttpError(422, 'Missing id');
        await execute('DELETE FROM ai_blocks WHERE id = ?', [bid]);
        break;
      }
      default:
        throw new HttpError(422, 'Unknown action');
    }
    await logActivity(user.id, b.action, 'ai_chat', id ? String(id) : undefined, { kind: b.kind });
    return json({ ok: true });
  });
}
