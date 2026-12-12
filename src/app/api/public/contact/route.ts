import { contactSchema, fieldErrors, looksLikeBot } from '@/lib/validation';
import { handle, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { cleanText } from '@/lib/server/sanitize';
import { execute } from '@/lib/db';

export async function POST(req: Request) {
  return handle(async () => {
    const ip = await publicFormGuard('contact', 5);
    const parsed = contactSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: 'formError', fields: fieldErrors(parsed.error) }, 422);
    const d = parsed.data;
    if (looksLikeBot(d)) return json({ ok: true });
    await execute('INSERT INTO contact_messages (name, email, phone, subject, message, ip) VALUES (?, ?, ?, ?, ?, ?)', [
      cleanText(d.name, 120), d.email ?? null, d.phone ? cleanText(d.phone, 30) : null, d.subject ? cleanText(d.subject, 255) : null,
      cleanText(d.message, 5000), ip,
    ]);
    return json({ ok: true });
  });
}
