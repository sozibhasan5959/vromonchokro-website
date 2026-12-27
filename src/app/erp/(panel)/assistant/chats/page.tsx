import Link from 'next/link';
import { can, requireUser } from '@/lib/server/auth';
import { query } from '@/lib/db';
import { BulkDelete, Pick, PickAll } from '@/components/admin/BulkDelete';
import { UnblockButton } from '@/components/admin/AssistantChatsAdmin';
import { Card, Empty, PageTitle, fmtDate } from '@/components/admin/ui';

export const metadata = { title: 'AI chats' };
export const dynamic = 'force-dynamic';

type Row = {
  id: number; locale: string; page: string | null; messages: number; updated_at: string; guest_name: string | null; guest_phone: string | null;
  needs_human: number; handoff_reason: string | null; strikes: number; flag_reason: string | null; booking_id: number | null; invoice_no: string | null; last: string | null;
};
const TABS = [['human', 'Needs a person'], ['bookings', 'Bookings'], ['flagged', 'Flagged'], ['all', 'All']] as const;

export default async function AiChats({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const canDelete = can.deleteBookings(await requireUser(can.use('ai_chats')));
  const sp = await searchParams;
  const [{ human }] = await query<{ human: number }>('SELECT COUNT(*) AS human FROM ai_chats WHERE needs_human = 1');
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : Number(human) ? 'human' : 'all';
  const where = tab === 'human' ? 'c.needs_human = 1' : tab === 'bookings' ? 'c.booking_id IS NOT NULL' : tab === 'flagged' ? 'c.strikes > 0' : '1 = 1';
  const rows = await query<Row>(
    `SELECT c.id, c.locale, c.page, c.messages, c.updated_at, c.guest_name, c.guest_phone, c.needs_human, c.handoff_reason, c.strikes, c.flag_reason, c.booking_id, b.invoice_no,
            (SELECT content FROM ai_messages m WHERE m.chat_id = c.id AND m.role = 'user' ORDER BY m.id DESC LIMIT 1) AS last
       FROM ai_chats c LEFT JOIN bookings b ON b.id = c.booking_id WHERE ${where} ORDER BY c.updated_at DESC LIMIT 100`);
  const blocks = await query<{ id: number; kind: string; value: string; reason: string | null; auto: number; expires_at: string | null; created_at: string }>(
    'SELECT id, kind, value, reason, auto, expires_at, created_at FROM ai_blocks WHERE expires_at IS NULL OR expires_at > NOW() ORDER BY id DESC LIMIT 100');

  return (
    <>
      <PageTitle title="AI chats" sub="Website chats with the AI assistant. Chats it handed to a person, bookings it took and guests it flagged show up here." />
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/erp/assistant/chats?tab=${k}`} aria-current={tab === k ? 'true' : undefined} data-testid={`chats-tab-${k}`}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === k ? 'bg-forest-800 text-white' : 'bg-white text-ink-700 ring-1 ring-ink-100 hover:bg-sand-100'}`}>
            {l}{k === 'human' && Number(human) ? ` (${human})` : ''}
          </Link>
        ))}
      </div>
      {rows.length ? (
        <BulkDelete type="chats" ids={rows.map((c) => Number(c.id))} enabled={canDelete}>
        <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
          <table className="w-full min-w-[760px] text-sm" data-testid="ai-chat-list">
            <thead className="border-b border-ink-100 bg-sand-100/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
              <tr>{canDelete ? <th className="w-8 py-3 pl-4"><PickAll /></th> : null}<th className="px-4 py-3">Chat</th><th className="px-3 py-3">Guest</th><th className="px-3 py-3">Last message</th><th className="px-3 py-3">State</th></tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-t border-ink-100 align-top hover:bg-sand-100/40">
                  {canDelete ? <td className="py-3 pl-4"><Pick id={Number(c.id)} label={`chat ${c.id}`} /></td> : null}
                  <td className="px-4 py-3"><Link href={`/erp/assistant/chats/${c.id}`} className="font-semibold text-forest-800 hover:underline">#{c.id}</Link><div className="text-xs text-ink-500">{fmtDate(c.updated_at, true)} · {c.locale} · {c.messages} msgs</div></td>
                  <td className="px-3 py-3">{c.guest_name || '–'}<div className="text-xs text-ink-500">{c.guest_phone || ''}</div></td>
                  <td className="max-w-[320px] px-3 py-3"><span className="line-clamp-2">{c.last || '–'}</span></td>
                  <td className="px-3 py-3"><div className="flex flex-wrap gap-1">
                    {Number(c.needs_human) ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800" title={c.handoff_reason || ''}>Needs a person</span> : null}
                    {c.invoice_no ? <Link href={`/erp/bookings/${c.booking_id}`} className="rounded-full bg-forest-100 px-2 py-0.5 text-xs font-semibold text-forest-800">Booking {c.invoice_no}</Link> : null}
                    {Number(c.strikes) ? <span className="rounded-full bg-ember-50 px-2 py-0.5 text-xs font-semibold text-ember-700" title={c.flag_reason || ''}>{c.strikes} strike{Number(c.strikes) > 1 ? 's' : ''}</span> : null}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </BulkDelete>
      ) : <Empty>{tab === 'human' ? 'No chat is waiting for a person.' : 'No chats here yet.'}</Empty>}

      <Card title="Blocked guests" className="mt-6">
        {blocks.length ? (
          <ul className="divide-y divide-ink-100 text-sm" data-testid="ai-blocks">
            {blocks.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><b>{b.kind === 'ip' ? 'Connection' : b.kind === 'phone' ? `Phone ${b.value}` : 'One chat'}</b>{b.auto ? ' · automatic' : ''} · {b.reason || '–'}<span className="block text-xs text-ink-500">{b.expires_at ? `until ${fmtDate(b.expires_at, true)}` : 'until unblocked'}</span></span>
                <UnblockButton id={b.id} />
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-ink-500">Nobody is blocked. Guests who keep repeating themselves or that the assistant flags are blocked for a while automatically (see AI assistant settings).</p>}
      </Card>
    </>
  );
}
