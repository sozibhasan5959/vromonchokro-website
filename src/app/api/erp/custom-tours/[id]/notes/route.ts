import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { claim, ownRequest } from '@/lib/server/scope';
import { addRequestNote } from '@/lib/server/dream';
import { cleanText } from '@/lib/server/sanitize';

export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.customTours);
    const id = parseId((await params).id);
    await claim(user, 'request', (await ownRequest(user, id)) as unknown as Record<string, unknown>);
    const note = cleanText((await readJson(req)).note, 3000).trim();
    if (!note) throw new HttpError(422, 'Write a note first');
    await addRequestNote(id, user.id, note);
    return json({ ok: true }, 201);
  });
}
