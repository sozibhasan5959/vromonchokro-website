import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { can, requireUser } from '@/lib/server/auth';
import { seesBooking } from '@/lib/server/scope';
import { getBooking } from '@/lib/server/bookings';
import { invoiceDefaults, loadInvoiceData, loadTripDetails } from '@/lib/server/invoice';
import { Invoice, InvoiceStyles, TripSheet, hasTripInfo, PAPERS, TEMPLATES, type InvLang, type Paper, type Template } from '@/components/invoice/Invoice';
import { InvoiceToolbar } from '@/components/admin/BookingAdmin';

export const metadata = { title: 'Invoice' };

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireUser(can.manageBookings);
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const b = await getBooking(id);
  if (!b || !seesBooking(me, b)) notFound();
  const sp = await searchParams;
  const def = await invoiceDefaults();
  const template = (TEMPLATES.some((t) => t.v === sp.template) ? sp.template : b.invoice_template || def.template) as Template;
  const paper = (PAPERS.some((p) => p.v === sp.paper) ? sp.paper : def.paper) as Paper;
  const copies = ['both', 'customer', 'office'].includes(sp.copies || '') ? sp.copies! : def.copies;
  const lang: InvLang = sp.lang === 'bn' || sp.lang === 'en' ? sp.lang : b.locale === 'bn' ? 'bn' : 'en';
  const [customer, office, trip] = await Promise.all([loadInvoiceData(b, lang), loadInvoiceData(b, lang, { office: true }), loadTripDetails(b, lang)]);
  const showTrip = sp.trip !== '0' && copies !== 'office' && hasTripInfo(trip);
  return (
    <>
      <InvoiceStyles paper={paper} />
      <div className="no-print"><Link href={`/erp/bookings/${id}`} className="mb-4 inline-flex items-center gap-1 text-sm text-ink-500 hover:text-ink-900"><ArrowLeft className="size-4" />Back to booking {b.invoice_no}</Link></div>
      <InvoiceToolbar templates={TEMPLATES} papers={PAPERS} value={{ template, paper, copies, lang, trip: sp.trip === '0' ? '0' : '1' }} bookingId={id} invoiceNo={b.invoice_no} hasTrip={hasTripInfo(trip)} canEdit={can.editBookings(me)} />
      <div className="inv-wrap print-area" data-testid="invoice-sheets">
        {copies !== 'office' ? <Invoice data={customer} template={template} copy="customer" lang={lang} /> : null}
        {showTrip ? <TripSheet data={customer} trip={trip} lang={lang} /> : null}
        {copies !== 'customer' ? <Invoice data={office} template={template} copy="office" lang={lang} /> : null}
      </div>
    </>
  );
}
