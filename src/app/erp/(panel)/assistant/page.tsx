import { can, requireUser } from '@/lib/server/auth';
import { query } from '@/lib/db';
import { getSettings } from '@/lib/repos/content';
import { assistantSettings } from '@/lib/server/assistant';
import { encryptionReady } from '@/lib/server/secret-box';
import Link from 'next/link';
import { AssistantSettingsForm, KnowledgeManager, ProviderManager, type KnowledgeRow, type ProviderRow } from '@/components/admin/AssistantAdmin';
import { ExampleManager, Playground, type ExampleRow } from '@/components/admin/AssistantChatsAdmin';
import { Card, PageTitle, btn } from '@/components/admin/ui';

export const metadata = { title: 'AI assistant' };
export const dynamic = 'force-dynamic';

export default async function AssistantPage() {
  await requireUser(can.use('assistant'));
  const today = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
  const [settings, providers, knowledge, examples, [stats]] = await Promise.all([
    getSettings(),
    query<ProviderRow & { used_day: string | null }>(
      `SELECT id, label, base_url, model, priority, daily_limit, is_enabled, used_today, DATE_FORMAT(used_day, '%Y-%m-%d') AS used_day, ok_count, fail_count,
              IF(cooldown_until > NOW(), DATE_FORMAT(cooldown_until, '%Y-%m-%d %H:%i'), NULL) AS resting, last_error,
              DATE_FORMAT(last_error_at, '%Y-%m-%d %H:%i') AS last_error_at, DATE_FORMAT(last_ok_at, '%Y-%m-%d %H:%i') AS last_ok_at
         FROM ai_providers ORDER BY priority, id`),
    query<KnowledgeRow>('SELECT id, title, content, is_active, sort_order, category FROM ai_knowledge ORDER BY sort_order, id'),
    query<ExampleRow>('SELECT id, question, answer, is_active FROM ai_examples ORDER BY id DESC'),
    query<{ chats: number; human: number; bookings: number }>(`SELECT (SELECT COUNT(*) FROM ai_chats WHERE created_at > NOW() - INTERVAL 7 DAY) AS chats,
      (SELECT COUNT(*) FROM ai_chats WHERE needs_human = 1) AS human, (SELECT COUNT(*) FROM ai_chats WHERE booking_id IS NOT NULL AND created_at > NOW() - INTERVAL 30 DAY) AS bookings`),
  ]);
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
        <Card title="Test the assistant">
          <p className="mb-4 text-sm text-ink-700">Chat with it here as a guest would, using the training below. Nothing is saved and no booking is made; the commands it would run (booking, payment, hand-over) are shown under each answer.</p>
          <Playground providers={providers.filter((p) => p.is_enabled).map((p) => ({ id: p.id, label: p.label }))} />
        </Card>
        <Card title="Training notes (what it knows and how it works)">
          <p className="mb-4 text-sm text-ink-700">Published packages, resorts, houseboats, rooms, events, visas, destinations, offers, FAQ, payment numbers and contact details are read from the website automatically. Add anything else here. <b>Rules</b> are always followed, <b>How to talk</b> sets the tone, <b>Taking bookings</b> sets the booking steps, <b>Facts</b> are policies and information (cancellation, pickup points, what is included).</p>
          <KnowledgeManager rows={knowledge} />
        </Card>
        <Card title="Model answers">
          <p className="mb-4 text-sm text-ink-700">Write how a question should be answered. The assistant follows the closest model answers. Fastest way: open a chat under AI chats and press “Teach a better answer” under a weak answer.</p>
          <ExampleManager rows={examples} />
        </Card>
        <Card title="Settings, bookings and abuse protection"><AssistantSettingsForm cfg={cfg} /></Card>
        <Card title="Conversations">
          <p className="text-sm text-ink-700">Last 7 days: <b>{stats.chats}</b> chats · last 30 days: <b>{stats.bookings}</b> bookings taken by the assistant · <b>{stats.human}</b> waiting for a person.</p>
          <Link href="/erp/assistant/chats" className={`${btn.secondary} mt-3`}>Open AI chats</Link>
        </Card>
      </div>
    </>
  );
}
