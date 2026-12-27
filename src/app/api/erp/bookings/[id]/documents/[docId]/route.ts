import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { adminGuard, handle, HttpError } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import { parseId } from '@/lib/server/admin-resource';
import { queryOne } from '@/lib/db';
import { ownBooking } from '@/lib/server/scope';
import { getDoc } from '@/lib/server/documents';

/** A customer document, for signed-in staff only. ?download=1 saves it instead of opening it. */
export function GET(req: Request, { params }: { params: Promise<{ id: string; docId: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, (u) => can.manageBookings(u) || can.viewPayments(u));
    const p = await params;
    await ownBooking(user, parseId(p.id));
    // People who only work on payments see payment screenshots, not the guests' other papers.
    if (!can.manageBookings(user) && !(await queryOne('SELECT id FROM booking_payments WHERE booking_id = ? AND proof_doc_id = ?', [parseId(p.id), parseId(p.docId)]))) throw new HttpError(403, 'This is not open for you');
    const d = await getDoc(parseId(p.id), parseId(p.docId));
    if (!d?.full) throw new HttpError(404, 'Document not found');
    const st = await stat(d.full).catch(() => null);
    if (!st?.isFile()) throw new HttpError(404, 'The file is missing on the server');
    const dl = new URL(req.url).searchParams.get('download') === '1';
    return new Response(Readable.toWeb(createReadStream(d.full)) as ReadableStream, {
      headers: {
        'Content-Type': d.mime, 'Content-Length': String(st.size), 'Cache-Control': 'private, no-store',
        'Content-Disposition': `${dl ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(d.original_name)}`,
        'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    });
  });
}
