import { execute } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { getBooking } from '@/lib/server/bookings';
import { DocError, deleteDoc, parseDocItems, saveDoc } from '@/lib/server/documents';

const MSG: Record<string, string> = {
  docChooseFile: 'Choose a file.', docTooLarge: 'The file is larger than 10 MB.', docUnknownItem: 'Unknown document item.',
  docTooMany: 'This booking already has the maximum number of files (40).', docBadType: 'Use a JPG, PNG, WebP photo or a PDF.', docSaveFailed: 'Could not save the file.',
};

async function bookingOf(params: Promise<{ id: string }>) {
  const b = await getBooking(parseId((await params).id));
  if (!b) throw new HttpError(404, 'Booking not found');
  return b;
}

/** Staff upload a document for the guest (multipart: file, item). */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.editBookings);
    const b = await bookingOf(params);
    const form = await req.formData().catch(() => null);
    try {
      await saveDoc(b, form?.get('file') as File, String(form?.get('item') || 'other'), { staff: user.id });
    } catch (e) {
      if (e instanceof DocError) throw new HttpError(e.status, MSG[e.code] || e.code);
      throw e;
    }
    return json({ ok: true });
  });
}

/** Extra documents to ask this guest for: { items: [{ label_bn, label_en, note_bn, note_en, required }] } */
export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.editBookings);
    const b = await bookingOf(params);
    const items = parseDocItems((await readJson(req)).items).map((d) => ({ label_bn: d.label_bn, label_en: d.label_en, note_bn: d.note_bn, note_en: d.note_en, required: d.required ? 'yes' : 'no' }));
    await execute('UPDATE bookings SET doc_items = ? WHERE id = ?', [items.length ? JSON.stringify(items) : null, b.id]);
    await logActivity(user.id, 'update', 'booking_doc_items', String(b.id));
    return json({ ok: true });
  });
}

export function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.editBookings);
    const b = await bookingOf(params);
    const id = Number(new URL(req.url).searchParams.get('doc'));
    if (!Number.isInteger(id) || !(await deleteDoc(b.id, id, { staff: user.id }))) throw new HttpError(404, 'Document not found');
    return json({ ok: true });
  });
}
