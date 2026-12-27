import { revalidateTag } from 'next/cache';
import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { cleanText } from '@/lib/server/sanitize';
import { encryptionReady, seal } from '@/lib/server/secret-box';
import { assistantSettings, buildContext, chatWithFailover, systemPrompt, validBaseUrl, type ChatTurn } from '@/lib/server/assistant';
import { cleanGuestText, parseActions } from '@/lib/server/assistant-actions';
import { getSettings } from '@/lib/repos/content';

const int = (v: unknown, min: number, max: number) => { const n = Number(v); return Number.isInteger(n) && n >= min && n <= max ? n : null; };

/** One endpoint for the ERP "AI assistant" page: settings, providers (API keys), knowledge. Admins only. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.use('assistant'));
    const b = await readJson(req);
    const id = int(b.id, 1, 2 ** 31);
    switch (b.action) {
      case 'settings': {
        const cfg = {
          enabled: !!b.enabled, name: cleanText(b.name, 40) || 'Chokro AI',
          greeting_bn: cleanText(b.greeting_bn, 400), greeting_en: cleanText(b.greeting_en, 400),
          suggestions_bn: String(b.suggestions_bn ?? '').split('\n').map((x) => cleanText(x, 80)).filter(Boolean).slice(0, 4).join('\n'),
          suggestions_en: String(b.suggestions_en ?? '').split('\n').map((x) => cleanText(x, 80)).filter(Boolean).slice(0, 4).join('\n'),
          instructions: String(b.instructions ?? '').replace(/[<>]/g, '').trim().slice(0, 3000),
          booking: b.booking !== false,
          max_per_chat: int(b.max_per_chat, 10, 500) ?? 60,
          max_per_ip_day: int(b.max_per_ip_day, 10, 2000) ?? 80,
          bookings_per_ip_day: int(b.bookings_per_ip_day, 1, 50) ?? 3,
          strikes_to_block: int(b.strikes_to_block, 2, 50) ?? 5,
          block_hours: int(b.block_hours, 1, 24 * 90) ?? 24,
        };
        await execute('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)', ['assistant', JSON.stringify(cfg)]);
        break;
      }
      case 'provider.save': {
        const label = cleanText(b.label, 80);
        const KNOWN: [RegExp, string][] = [[/gemini|google/i, 'https://generativelanguage.googleapis.com/v1beta/openai'], [/groq/i, 'https://api.groq.com/openai/v1'],
          [/openrouter/i, 'https://openrouter.ai/api/v1'], [/mistral/i, 'https://api.mistral.ai/v1'], [/cerebras/i, 'https://api.cerebras.ai/v1'], [/openai|gpt/i, 'https://api.openai.com/v1']];
        // Staff should not need to know the address of a well-known provider: fill it in from the name or model.
        const base = (String(b.base_url || '').trim() || KNOWN.find(([re]) => re.test(`${b.label} ${b.model}`))?.[1] || '').replace(/\/+$/, '');
        const model = String(b.model || '').trim().slice(0, 160);
        const errors: Record<string, string> = {};
        if (!label) errors.label = 'Give it a name';
        if (!validBaseUrl(base)) errors.base_url = base ? 'Must be an https:// address' : 'Choose a provider from the list, or paste its API address';
        if (!/^[\w.:/@-]{2,160}$/.test(model)) errors.model = 'Model name as the provider writes it';
        const key = typeof b.api_key === 'string' ? b.api_key.trim() : '';
        if (key && (key.length < 8 || key.length > 500 || /\s/.test(key))) errors.api_key = 'This does not look like an API key';
        if (!id && !key) errors.api_key = 'Paste the API key';
        if (Object.keys(errors).length) throw new HttpError(422, 'Please fix the highlighted fields', errors);
        if (key && !encryptionReady()) throw new HttpError(422, 'PAYMENT_ENCRYPTION_KEY is not set on the server, so keys cannot be stored safely.');
        const vals = [label, base, model, int(b.priority, 0, 999) ?? 10, int(b.daily_limit, 1, 10_000_000), b.is_enabled === false ? 0 : 1];
        if (id) {
          const r = await execute(`UPDATE ai_providers SET label = ?, base_url = ?, model = ?, priority = ?, daily_limit = ?, is_enabled = ?${key ? ', key_enc = ?, cooldown_until = NULL, last_error = NULL' : ''} WHERE id = ?`,
            [...vals, ...(key ? [seal({ key })] : []), id]);
          if (!r.affectedRows) throw new HttpError(404, 'Not found');
        } else {
          await execute('INSERT INTO ai_providers (label, base_url, model, priority, daily_limit, is_enabled, key_enc) VALUES (?, ?, ?, ?, ?, ?, ?)', [...vals, seal({ key })]);
        }
        break;
      }
      case 'provider.toggle':
        if (!id) throw new HttpError(422, 'Missing id');
        await execute('UPDATE ai_providers SET is_enabled = ? WHERE id = ?', [b.is_enabled ? 1 : 0, id]);
        break;
      case 'provider.reset':
        if (!id) throw new HttpError(422, 'Missing id');
        await execute('UPDATE ai_providers SET cooldown_until = NULL, used_today = 0 WHERE id = ?', [id]);
        break;
      case 'provider.delete':
        if (!id) throw new HttpError(422, 'Missing id');
        await execute('DELETE FROM ai_providers WHERE id = ?', [id]);
        break;
      case 'provider.test': {
        if (!id) throw new HttpError(422, 'Missing id');
        const r = await chatWithFailover([{ role: 'system', content: 'You are a connection test. Answer in one short line.' }, { role: 'user', content: 'Say "OK" and the name of your model.' }], id);
        await logActivity(user.id, 'test', 'ai_provider', String(id), { ok: !!r.text });
        return json(r.text ? { ok: true, reply: r.text.slice(0, 200) } : { ok: false, error: ((r as { errors: string[] }).errors[0] || 'No answer').replace(/^[^:]+: /, '') });
      }
      case 'knowledge.save': {
        const title = cleanText(b.title, 200);
        const content = String(b.content || '').replace(/[<>]/g, '').trim().slice(0, 5000);
        if (!title || content.length < 3) throw new HttpError(422, 'Write a title and the text', { title: title ? '' : 'Required', content: content.length < 3 ? 'Required' : '' });
        const category = ['fact', 'rule', 'style', 'booking'].includes(b.category) ? b.category : 'fact';
        const vals = [title, content, b.is_active === false ? 0 : 1, int(b.sort_order, -999, 9999) ?? 0, category];
        if (id) await execute('UPDATE ai_knowledge SET title = ?, content = ?, is_active = ?, sort_order = ?, category = ? WHERE id = ?', [...vals, id]);
        else await execute('INSERT INTO ai_knowledge (title, content, is_active, sort_order, category) VALUES (?, ?, ?, ?, ?)', vals);
        break;
      }
      case 'knowledge.delete':
        if (!id) throw new HttpError(422, 'Missing id');
        await execute('DELETE FROM ai_knowledge WHERE id = ?', [id]);
        break;
      case 'example.save': {
        const question = cleanText(b.question, 600);
        const answer = String(b.answer || '').replace(/[<>]/g, '').trim().slice(0, 3000);
        if (question.length < 2 || answer.length < 2) throw new HttpError(422, 'Write the question and the answer', { question: question.length < 2 ? 'Required' : '', answer: answer.length < 2 ? 'Required' : '' });
        const fromChat = int(b.from_chat_id, 1, 2 ** 31);
        if (id) await execute('UPDATE ai_examples SET question = ?, answer = ?, is_active = ? WHERE id = ?', [question, answer, b.is_active === false ? 0 : 1, id]);
        else await execute('INSERT INTO ai_examples (question, answer, is_active, from_chat_id, created_by) VALUES (?, ?, ?, ?, ?)', [question, answer, b.is_active === false ? 0 : 1, fromChat, user.id]);
        break;
      }
      case 'example.delete':
        if (!id) throw new HttpError(422, 'Missing id');
        await execute('DELETE FROM ai_examples WHERE id = ?', [id]);
        break;
      case 'playground': {
        // Try the assistant as a guest would, with the current training. Commands are shown, never run.
        const locale = b.locale === 'en' ? 'en' : 'bn';
        const list = Array.isArray(b.messages) ? b.messages.slice(-12) : [];
        const turns = list.filter((m: { role?: string; content?: unknown }) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
          .map((m: { role: 'user' | 'assistant'; content: string }) => ({ role: m.role, content: m.role === 'user' ? cleanGuestText(m.content).slice(0, 600) : m.content.slice(0, 1500) }));
        if (!turns.length || turns[turns.length - 1].role !== 'user') throw new HttpError(422, 'Write a message');
        const s = assistantSettings(((await getSettings()) as Record<string, unknown> as { assistant?: Record<string, unknown> }).assistant);
        const q = turns.filter((t: ChatTurn) => t.role === 'user').slice(-3).map((t: ChatTurn) => t.content).join(' ');
        const context = await buildContext(q, locale);
        const r = await chatWithFailover([{ role: 'system', content: systemPrompt(s, locale, context, { booking: null }) }, ...turns], int(b.provider, 1, 2 ** 31) ?? undefined);
        if (!r.text) return json({ ok: false, error: ((r as { errors: string[] }).errors[0] || 'No provider answered').replace(/^[^:]+: /, '') });
        const parsed = parseActions(r.text);
        return json({ ok: true, reply: parsed.text, actions: parsed.actions, provider: (r as { provider: string }).provider, context_chars: context.length });
      }
      case 'chats.clear':
        await execute('DELETE FROM ai_chats WHERE updated_at < NOW() - INTERVAL 30 DAY');
        break;
      default:
        throw new HttpError(422, 'Unknown action');
    }
    await logActivity(user.id, 'update', 'assistant', id ? String(id) : undefined, { action: b.action });
    revalidateTag('content');
    const n = await queryOne<{ n: number }>('SELECT COUNT(*) AS n FROM ai_providers');
    return json({ ok: true, providers: Number(n?.n) });
  });
}
