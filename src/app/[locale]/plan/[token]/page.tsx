import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { PlanGuest } from '@/components/plan/PlanGuest';
import { dhakaToday } from '@/lib/dates';
import { guestView } from '@/lib/dream';
import { isLocale, lp } from '@/lib/i18n';
import { getPlanByToken, planBusiness } from '@/lib/server/dream';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Tour plan', robots: { index: false, follow: false }, referrer: 'no-referrer' };

/** A tour plan as the guest sees it. Only what they may see leaves the server: no cost price, no hidden line prices. */
export default async function GuestPlanPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params;
  const p = await getPlanByToken(token);
  if (!isLocale(locale) || !p || p.status === 'draft') notFound();
  if (locale !== p.lang) redirect(lp(p.lang, `/plan/${token}`));
  return (
    <div className="bg-sand-100 py-6 md:py-10"><div className="container-x max-w-[880px]">
      <PlanGuest token={token} status={p.status} expired={!!p.valid_until && p.valid_until < dhakaToday()}
        doc={{ planNo: p.plan_no, date: String(p.created_at).slice(0, 10), validUntil: p.valid_until, title: p.title, name: p.name, lang: p.lang, view: guestView(p.data), business: await planBusiness(p.lang) }} />
    </div></div>
  );
}
