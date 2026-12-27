import Link from 'next/link';
import { Mail, MailOpen } from 'lucide-react';
import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { BulkDelete, Pick } from '@/components/admin/BulkDelete';
import { RowButton, DeleteIcon } from '@/components/admin/Actions';
import { Empty, PageTitle, Pager, btn, fmtDate } from '@/components/admin/ui';

export const metadata = { title: 'Contact messages' };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ page?: string; unread?: string }> }) {
  const me = await requireUser(can.use('messages'));
  const sp = await searchParams;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const where = sp.unread ? 'WHERE is_read = 0' : '';
  const [{ n }] = await query<{ n: number }>(`SELECT COUNT(*) AS n FROM contact_messages ${where}`);
  const rows = await query<Record<string, any>>(`SELECT * FROM contact_messages ${where} ORDER BY id DESC LIMIT 20 OFFSET ${(page - 1) * 20}`);
  const pages = Math.max(1, Math.ceil(Number(n) / 20));
  return (
    <>
      <PageTitle title="Contact messages" sub={`${n} message${Number(n) === 1 ? '' : 's'}`}
        actions={<Link href={sp.unread ? '/erp/messages' : '/erp/messages?unread=1'} className={btn.secondary}>{sp.unread ? 'Show all' : 'Unread only'}</Link>} />
      {rows.length ? (
        <BulkDelete type="messages" ids={rows.map((m) => Number(m.id))} enabled={can.deleteBookings(me)}>
        <ul className="space-y-3">
          {rows.map((m) => (
            <li key={m.id} className={`rounded-xl border bg-white p-5 ${m.is_read ? 'border-ink-100' : 'border-forest-600/50 shadow-sm'}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{!m.is_read ? <span className="mr-2 inline-block size-2 rounded-full bg-ember-600" aria-label="Unread" /> : null}{m.subject || '(no subject)'}</p>
                  <p className="text-sm text-ink-500">{m.name} · <a className="underline" href={`mailto:${m.email}?subject=${encodeURIComponent('Re: ' + (m.subject || 'Your message'))}`}>{m.email}</a>{m.phone ? <> · <a className="underline" href={`tel:${m.phone}`}>{m.phone}</a></> : null} · {fmtDate(m.created_at, true)}</p>
                </div>
                <div className="flex gap-1">
                  <RowButton path={`/api/erp/messages/${m.id}`} method="PATCH" body={{ is_read: !m.is_read }} className={btn.ghost} label={m.is_read ? <><Mail className="size-4" /><span className="sr-only">Mark unread</span></> : <><MailOpen className="size-4" /><span className="sr-only">Mark read</span></>} />
                  {can.deleteBookings(me) ? <span className="self-center pl-2"><Pick id={Number(m.id)} label={`message of ${m.name}`} /></span> : null}
                  {can.manageSettings(me) ? <RowButton path={`/api/erp/messages/${m.id}`} method="DELETE" danger confirmText="Delete this message?" label={<><DeleteIcon /><span className="sr-only">Delete</span></>} /> : null}
                </div>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ink-700">{m.message}</p>
            </li>
          ))}
        </ul>
        </BulkDelete>
      ) : <Empty>No messages.</Empty>}
      <Pager page={page} pages={pages} href={(p) => `/erp/messages?page=${p}${sp.unread ? '&unread=1' : ''}`} />
    </>
  );
}
