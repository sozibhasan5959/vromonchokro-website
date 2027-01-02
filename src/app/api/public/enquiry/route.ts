import { enquirySchema, fieldErrors, looksLikeBot } from '@/lib/validation';
import { handle, json } from '@/lib/server/api';
import { insertEnquiry, publicFormGuard, resolveItem } from '@/lib/server/public-forms';

export async function POST(req: Request) {
  return handle(async () => {
    const ip = await publicFormGuard('enquiry', 6);
    const body = await req.json().catch(() => ({}));
    const parsed = enquirySchema.safeParse(body);
    if (!parsed.success) return json({ error: 'formError', fields: fieldErrors(parsed.error) }, 422);
    const d = parsed.data;
    // Pretend success to bots so they do not retry, but store nothing.
    if (looksLikeBot(d)) return json({ ok: true, reference: 'VC-000000-0000' });
    const item = await resolveItem(d.item_type, d.item_slug);
    const reference = await insertEnquiry({
      kind: d.kind, item_type: item ? d.item_type : undefined, item_id: item?.id ?? null, item_title: item?.title ?? null,
      name: d.name, phone: d.phone, email: d.email, destination: d.destination, travel_date: d.travel_date,
      adults: d.adults, children: d.children, infants: d.infants, message: d.message, locale: d.locale, ip,
    });
    return json({ ok: true, reference });
  });
}
