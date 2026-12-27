import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId } from '@/lib/server/admin-resource';
import { getBooking } from '@/lib/server/bookings';
import { DocError, PROOF_KEY, saveDoc } from '@/lib/server/documents';

const MSG: Record<string, string> = {
  docChooseFile: 'Choose a file.', docTooLarge: 'The screenshot is larger than 10 MB.', docTooMany: 'This booking already has the maximum number of files (40).',
  docBadType: 'Use a JPG, PNG, WebP photo or a PDF.', docSaveFailed: 'Could not save the file.',
};

/** Staff attach the screenshot or slip of a payment (multipart: file). Private: only signed-in staff can open it. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, (u) => can.manageBookings(u) || can.viewPayments(u));
    const id = parseId((await params).id);
    const p = await queryOne<{ booking_id: number }>('SELECT booking_id FROM booking_payments WHERE id = ?', [id]);
    const b = p ? await getBooking(p.booking_id) : null;
    if (!b) throw new HttpError(404, 'Payment not found');
    const form = await req.formData().catch(() => null);
    try {
      const doc = await saveDoc(b, form?.get('file') as File, PROOF_KEY, { staff: user.id });
      await execute('UPDATE booking_payments SET proof_doc_id = ? WHERE id = ?', [doc, id]);
    } catch (e) {
      if (e instanceof DocError) throw new HttpError(e.status, MSG[e.code] || e.code);
      throw e;
    }
    await logActivity(user.id, 'update', 'payment_proof', String(id));
    return json({ ok: true });
  });
}
