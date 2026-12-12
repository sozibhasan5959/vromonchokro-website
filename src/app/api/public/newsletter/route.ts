import { fieldErrors, looksLikeBot, newsletterSchema } from '@/lib/validation';
import { handle, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { execute } from '@/lib/db';

export async function POST(req: Request) {
  return handle(async () => {
    const ip = await publicFormGuard('newsletter', 5);
    const parsed = newsletterSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: 'formError', fields: fieldErrors(parsed.error) }, 422);
    const d = parsed.data;
    if (looksLikeBot(d)) return json({ ok: true });
    // Re-subscribing an existing address reactivates it; the response is identical either way (no email enumeration).
    await execute(
      `INSERT INTO newsletter_subscribers (email, source, ip) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE status = 'active'`,
      [d.email, d.source?.slice(0, 50) ?? 'website', ip],
    );
    return json({ ok: true });
  });
}
