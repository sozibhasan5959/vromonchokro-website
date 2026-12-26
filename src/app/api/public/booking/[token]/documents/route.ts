import { handle, HttpError, json } from '@/lib/server/api';
import { readJson } from '@/lib/server/admin-resource';
import { publicFormGuard } from '@/lib/server/public-forms';
import { getBookingByToken } from '@/lib/server/bookings';
import { DocError, PROOF_KEY, deleteDoc, saveDoc } from '@/lib/server/documents';

/** The customer uploads (POST multipart: file, item) or removes (DELETE {id}) a document on their booking page. */
async function bookingOf(params: Promise<{ token: string }>) {
  const b = await getBookingByToken((await params).token);
  if (!b) throw new HttpError(404, 'notFound');
  if (b.status === 'cancelled') throw new HttpError(409, 'docClosed');
  return b;
}

export function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    await publicFormGuard('doc-upload', 40, 10 * 60_000);
    const b = await bookingOf(params);
    const form = await req.formData().catch(() => null);
    const file = form?.get('file');
    try {
      const item = String(form?.get('item') || 'other');
      await saveDoc(b, file as File, item === PROOF_KEY ? 'other' : item);
    } catch (e) {
      if (e instanceof DocError) throw new HttpError(e.status, e.code);
      throw e;
    }
    return json({ ok: true });
  });
}

export function DELETE(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    await publicFormGuard('doc-delete', 40, 10 * 60_000);
    const b = await bookingOf(params);
    const id = Number((await readJson(req)).id);
    if (!Number.isInteger(id) || !(await deleteDoc(b.id, id, { customerOnly: true }))) throw new HttpError(404, 'notFound');
    return json({ ok: true });
  });
}
