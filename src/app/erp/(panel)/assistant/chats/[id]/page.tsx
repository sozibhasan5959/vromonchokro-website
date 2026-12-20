import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { can, requireUser } from '@/lib/server/auth';
import { query, queryOne } from '@/lib/db';
import { ChatActions, TeachButton } from '@/components/admin/AssistantChatsAdmin';
import { Card, fmtDate } from '@/components/admin/ui';

export const metadata = { title: 'AI chat' };
export const dynamic = 'force-dynamic';

const ACTION_LABEL: Record<string, string> = {
  booking: 'Booking created', payment: 'Payment reported', handoff: 'Passed to a person', flag: 'Flagged', blocked: 'Blocked', repeat: 'Repeated message',
  'booking-missing': 'Booking: details missing', 'booking-limit': 'Booking limit hit', 'booking-exists': 'Booking already made', 'payment-missing': 'Payment: details missing',
  'payment-used': 'TrxID already used', 'payment-limit': 'Too many payments waiting', 'payment-nobooking': 'Payment without booking', error: 'Error',
};

export default async function AiChat({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(can.manageEnquiries);
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const c = await queryOne<{ id: number; locale: string; page: string | null; created_at: string; guest_name: string | null; guest_phone: string | null; needs_human: number; handoff_reason: string | null;
    handled_at: string | null; handler: string | null; strikes: number; flag_reason: string | null; booking_id: number | null; invoice_no: string | null; booking_status: string | null }>(
    `SELECT c.*, u.name AS handler, b.invoice_no, b.status AS booking_status FROM ai_chats c LEFT JOIN users u ON u.id = c.handled_by LEFT JOIN bookings b ON b.id = c.booking_id WHERE c.id = ?`, [id]);
  if (!c) notFound();
  const msgs = await query<{ id: number; role: 'user' | 'assistant'; content: string; provider: string | null; action: string | null; created_at: string }>(
    'SELECT id, role, content, provider, action, created_at FROM ai_messages WHERE chat_id = ? ORDER BY id', [id]);
  const teach = can.manageSettings(me.role);

  return (
    <>
      <Link href="/erp/assistant/chats" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-500 hover:text-ink-900"><ArrowLeft className="size-4" />All AI chats</Link>
      <h1 className="mb-6 text-2xl font-bold text-forest-950">AI chat #{c.id}</h1>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card title="Conversation">
          <div className="space-y-3 text-sm" data-testid="chat-transcript">
            {msgs.map((m, i) => (
              <div key={m.id} className={m.role === 'user' ? 'ml-auto max-w-[85%] rounded-lg bg-forest-800 px-3 py-2 text-white' : 'max-w-[85%] rounded-lg bg-sand-100 px-3 py-2'}>
                <p className="whitespace-pre-line">{m.content}</p>
                <p className={`mt-1 text-[11px] ${m.role === 'user' ? 'text-white/70' : 'text-ink-500'}`}>
                  {fmtDate(m.created_at, true)}{m.provider ? ` · ${m.provider}` : ''}{m.action ? ` · ${ACTION_LABEL[m.action] || m.action}` : ''}
                </p>
                {teach && m.role === 'assistant' && m.provider !== 'system' && m.provider !== 'fallback' && msgs[i - 1]?.role === 'user'
                  ? <TeachButton chatId={c.id} question={msgs[i - 1].content} answer={m.content} /> : null}
              </div>
            ))}
          </div>
        </Card>
        <aside className="space-y-6">
          <Card title="Guest">
            <dl className="grid grid-cols-[90px_1fr] gap-y-1.5 text-sm">
              <dt className="text-ink-500">Name</dt><dd>{c.guest_name || '–'}</dd>
              <dt className="text-ink-500">Phone</dt><dd>{c.guest_phone ? <a className="text-forest-800 underline" href={`tel:${c.guest_phone}`}>{c.guest_phone}</a> : '–'}</dd>
              <dt className="text-ink-500">Started</dt><dd>{fmtDate(c.created_at, true)}</dd>
              <dt className="text-ink-500">Page</dt><dd className="break-all">{c.page || '–'}</dd>
              <dt className="text-ink-500">Booking</dt><dd>{c.invoice_no ? <Link className="font-semibold text-forest-800 underline" href={`/erp/bookings/${c.booking_id}`} data-testid="chat-booking">{c.invoice_no}</Link> : '–'}{c.booking_status ? ` · ${c.booking_status}` : ''}</dd>
            </dl>
            {Number(c.needs_human) ? <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900"><b>Needs a person:</b> {c.handoff_reason || '–'}</p>
              : c.handled_at ? <p className="mt-3 text-xs text-ink-500">Handled {c.handler ? `by ${c.handler} ` : ''}{fmtDate(c.handled_at, true)}</p> : null}
            {Number(c.strikes) ? <p className="mt-3 rounded-md bg-ember-50 px-3 py-2 text-sm text-ember-800"><b>{c.strikes} strike{Number(c.strikes) > 1 ? 's' : ''}:</b> {c.flag_reason || '–'}</p> : null}
          </Card>
          <Card title="Actions"><ChatActions id={c.id} needsHuman={!!Number(c.needs_human)} hasPhone={!!c.guest_phone} /></Card>
        </aside>
      </div>
    </>
  );
}
