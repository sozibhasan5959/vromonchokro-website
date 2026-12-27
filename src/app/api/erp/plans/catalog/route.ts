import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import { planCatalog, planFromTour } from '@/lib/server/dream';

/** GET ?lang=bn: every price staff can pick. GET ?tour=ID: one saved package as a starting point. */
export function GET(req: Request) {
  return handle(async () => {
    await adminGuard(req, can.customTours);
    const q = new URL(req.url).searchParams;
    const lang = q.get('lang') === 'en' ? 'en' : 'bn';
    if (q.get('tour')) {
      const t = await planFromTour(Number(q.get('tour')) || 0, lang);
      if (!t) throw new HttpError(404, 'Not found');
      return json(t);
    }
    return json({ items: await planCatalog(lang) });
  });
}
