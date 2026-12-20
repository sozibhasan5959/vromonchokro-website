import { can, requireUser } from '@/lib/server/auth';
import { query } from '@/lib/db';
import { getSettings } from '@/lib/repos/content';
import { assistantSettings } from '@/lib/server/assistant';
import { encryptionReady } from '@/lib/server/secret-box';
import { AssistantSettingsForm, KnowledgeManager, ProviderManager, type KnowledgeRow, type ProviderRow } from '@/components/admin/AssistantAdmin';
import { Card, PageTitle, fmtDate } from '@/components/admin/ui';

export const metadata = { title: 'AI assistant' };
export const dynamic = 'force-dynamic';

export default async function AssistantPage() {
  await requireUser(can.manageSettings);
  const today = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
  const [settings, providers, knowledge, chats] = await Promise.all([
    getSettings(),
    query<ProviderRow & { used_day: string | null }>(
      `SELECT id, label, base_url, model, priority, daily_limit, is_enabled, used_today, DATE_FORMAT(used_day, '%Y-%m-%d') AS used_day, ok_count, fail_count,
              IF(cooldown_until > NOW(), DATE_FORMAT(cooldown_until, '%Y-%m-%d %H:%i'), NULL) AS resting, last_error,
              DATE_FORMAT(last_error_at, '%Y-%m-%d %H:%i') AS last_error_at, DATE_FORMAT(last_ok_at, '%Y-%m-%d %H:%i') AS last_ok_at
         FROM ai_providers ORDER BY priority, id`),
    query<KnowledgeRow>('SELECT id, title, content, is_active, sort_order FROM ai_knowledge ORDER BY sort_order, id'),
    query<{ id: number; locale: string; page: string | null; messages: number; updated_at: string }>('SELECT id, locale, page, messages, updated_at FROM ai_chats ORDER BY updated_at DESC LIMIT 30'),
  ]);
  const msgs = chats.length ? await query<{ chat_id: number; role: string; content: string; provider: string | null }>(
    `SELECT chat_id, role, content, provider FROM ai_messages WHERE chat_id IN (${chats.map(() => '?').join(',')}) ORDER BY id`, chats.map((c) => c.id)) : [];
  const cfg = assistantSettings((settings as Record<string, unknown> as { assistant?: Record<string, unknown> }).assistant);
  const ready = providers.some((p) => p.is_enabled);

  return (
    <>
      <PageTitle title="AI assistant" sub="The chat button on the website answers guests from your packages, prices, rooms, visas, FAQ and the notes below." />
      {!encryptionReady() ? <p className="mb-4 rounded-lg bg-ember-50 px-4 py-3 text-sm text-ember-800">PAYMENT_ENCRYPTION_KEY is not set on the server, so API keys cannot be saved yet.</p> : null}
      {cfg.enabled && !ready ? <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">The button stays hidden on the website until at least one provider is added and turned on.</p> : null}
      <div className="space-y-6">
        <Card title="AI providers (automatic switching)">
          <p className="mb-4 text-sm text-ink-700">Add 4-5 API keys from free providers. Each question goes to the first provider in the order that is ready. If it hits its limit, the key is wrong or it does not answer, it rests and the next one answers, so guests are not left waiting. If every provider fails, the guest is asked to call or WhatsApp.</p>
          <ProviderManager rows={providers.map((p) => ({ ...p, used_today: p.used_day === today ? p.used_today : 0 }))} />
        </Card>
        <Card title="What the assistant knows (training notes)">
          <p className="mb-4 text-sm text-ink-700">Published packages, resorts, houseboats, rooms, events, visas, destinations, offers, FAQ and contact details are read from the website automatically. Add anything else here: payment and cancellation rules, pickup points, what is included, how to reach you.</p>
          <KnowledgeManager rows={knowledge} />
        </Card>
        <Card title="Settings"><AssistantSettingsForm cfg={cfg} /></Card>
        <Card title="Recent conversations">
          {chats.length ? (
            <div className="space-y-2" data-testid="ai-chats">
              {chats.map((c) => (
                <details key={c.id} className="rounded-lg border border-ink-100 px-3 py-2">
                  <summary className="cursor-pointer text-sm"><b>#{c.id}</b> · {fmtDate(c.updated_at, true)} · {c.locale} · {c.messages} messages{c.page ? <span className="text-ink-500"> · {c.page}</span> : null}</summary>
                  <div className="mt-2 space-y-1.5 text-sm">
                    {msgs.filter((m) => m.chat_id === c.id).map((m, i) => (
                      <p key={i} className={m.role === 'user' ? 'font-semibold text-ink-900' : 'whitespace-pre-line text-ink-700'}>{m.role === 'user' ? 'Guest: ' : `AI${m.provider ? ` (${m.provider})` : ''}: `}{m.content}</p>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          ) : <p className="text-sm text-ink-500">No conversations yet.</p>}
        </Card>
      </div>
    </>
  );
}
