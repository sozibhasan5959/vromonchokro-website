import { dmy } from '@/lib/dates';
import Link from 'next/link';
import { Fragment } from 'react';
import { notFound } from 'next/navigation';
import { ArrowLeft, Mail, MessageCircle, Phone } from 'lucide-react';
import { query, queryOne } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { getSettings } from '@/lib/repos/content';
import { EnquiryControls, NoteForm } from '@/components/admin/Actions';
import { ConvertEnquiry } from '@/components/admin/BookingAdmin';
import { Badge, Card, btn, fmtDate } from '@/components/admin/ui';
import { DeleteOne } from '@/components/admin/BulkDelete';
import { seesEnquiry } from '@/lib/server/scope';
import { LinkedTasks } from '@/components/admin/LinkedTasks';

export const metadata = { title: 'Enquiry' };

function waNumber(phone: string) {
  const d = phone.replace(/\D/g, '');
  return d.startsWith('880') ? d : d.startsWith('0') ? `88${d}` : d;
}

export default async function EnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(can.manageEnquiries);
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const e = await queryOne<Record<string, any>>('SELECT * FROM enquiries WHERE id = ?', [id]);
  if (!e || !seesEnquiry(me, e)) notFound();
  const [notes, users, s] = await Promise.all([
    query<Record<string, any>>('SELECT n.*, u.name AS author FROM enquiry_notes n LEFT JOIN users u ON u.id = n.user_id WHERE n.enquiry_id = ? ORDER BY n.id DESC', [id]),
    query<{ id: number; name: string }>("SELECT id, name FROM users WHERE is_active = 1 ORDER BY name"),
    getSettings(),
  ]);
  const booking = await queryOne<{ id: number; invoice_no: string }>('SELECT id, invoice_no FROM bookings WHERE enquiry_id = ?', [id]).catch(() => null);
  const brand = s.business?.name_en || 'VromonChokro';
  const waText = encodeURIComponent(`Assalamu alaikum ${e.name}, this is ${brand} about your enquiry ${e.reference}${e.item_title ? ` (${e.item_title})` : ''}.`);
  const ADMIN_KEY: Record<string, string> = { tour: 'tours', event: 'events', visa: 'visas', resort: 'resorts', houseboat: 'houseboats' };
  const itemLink = e.item_id && ADMIN_KEY[e.item_type] ? `/erp/r/${ADMIN_KEY[e.item_type]}/${e.item_id}` : null;

  const rows: [string, React.ReactNode][] = [
    ['Type', <span key="k" className="capitalize">{e.kind}</span>],
    ['Package / item', itemLink ? <Link key="i" href={itemLink} className="text-forest-800 underline">{e.item_title}</Link> : e.item_title || '–'],
    ['Destination', e.destination || '–'],
    ['Travel date', dmy(e.travel_date) || 'Flexible / not given'],
    ['Travellers', `${e.adults} adult${e.adults === 1 ? '' : 's'}${e.children ? `, ${e.children} child${e.children === 1 ? '' : 'ren'}` : ''}${e.infants ? `, ${e.infants} infant${e.infants === 1 ? '' : 's'} (under 2)` : ''}`],
    ['Submitted', fmtDate(e.created_at, true)],
    ['Language / source', `${e.locale === 'en' ? 'English' : 'বাংলা'} · ${e.source || 'website'}`],
  ];

  return (
    <>
      <Link href="/erp/enquiries" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-500 hover:text-ink-900"><ArrowLeft className="size-4" />All enquiries</Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-bold text-forest-950">{e.reference}</h1>
        <Badge value={e.status} />
        {can.deleteBookings(me) ? <span className="ml-auto"><DeleteOne type="enquiries" id={id} what={`enquiry ${e.reference}`} after="/erp/enquiries" label="Delete" /></span> : null}
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Card title="Guest">
            <p className="text-xl font-semibold">{e.name}</p>
            <div className="mt-2 space-y-1 text-sm text-ink-700"><p>{e.phone}</p>{e.email ? <p>{e.email}</p> : null}</div>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href={`tel:${e.phone}`} className={btn.secondary}><Phone className="size-4" />Call</a>
              <a href={`https://wa.me/${waNumber(e.phone)}?text=${waText}`} target="_blank" rel="noopener noreferrer" className={btn.secondary}><MessageCircle className="size-4" />WhatsApp</a>
              {e.email ? <a href={`mailto:${e.email}?subject=${encodeURIComponent(`${brand} enquiry ${e.reference}`)}`} className={btn.secondary}><Mail className="size-4" />Email</a> : null}
            </div>
          </Card>
          <Card title="Request">
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[160px_1fr]">
              {rows.map(([k, v]) => (<Fragment key={k}><dt className="text-ink-500">{k}</dt><dd>{v}</dd></Fragment>))}
            </dl>
            {e.message ? <div className="mt-5 whitespace-pre-wrap rounded-lg bg-sand-100 p-4 text-sm">{e.message}</div> : null}
          </Card>
          <Card title="Notes & history">
            <NoteForm id={e.id} />
            <ol className="mt-6 space-y-4 border-l-2 border-sand-200 pl-4">
              {notes.map((n) => (
                <li key={n.id} className="text-sm">
                  <p className="text-xs text-ink-500">{n.author || 'System'} · {fmtDate(n.created_at, true)}</p>
                  <p className="mt-1 whitespace-pre-wrap">{n.note}</p>
                </li>
              ))}
              <li className="text-sm"><p className="text-xs text-ink-500">{fmtDate(e.created_at, true)}</p><p className="mt-1">{e.created_by ? `Written down by ${users.find((u) => u.id === e.created_by)?.name || 'staff'}.` : 'Enquiry received from the website.'}</p></li>
            </ol>
          </Card>
        </div>
        <aside className="space-y-6">
          {can.manageBookings(me) ? (
            <Card title="Booking">
              {booking ? <Link href={`/erp/bookings/${booking.id}`} className="font-mono font-semibold text-forest-800 underline">{booking.invoice_no}</Link> : <><p className="mb-3 text-sm text-ink-500">Guest ready to book? Create a booking with an invoice number, price and payment tracking.</p><ConvertEnquiry id={e.id} /></>}
            </Card>
          ) : null}
          <Card title="Manage"><EnquiryControls id={e.id} status={e.status} assignedTo={e.assigned_to} users={users} canAssign={can.assign(me)} me={me.id} /></Card>
          <LinkedTasks type="enquiry" id={e.id} label={`enquiry ${e.reference}`} me={me} />
          <Card title="Technical"><p className="break-all text-xs text-ink-500">IP {e.ip || '–'}<br />{e.user_agent || ''}</p></Card>
        </aside>
      </div>
    </>
  );
}
