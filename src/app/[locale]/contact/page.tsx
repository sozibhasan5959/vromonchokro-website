import type { Metadata } from 'next';
import { Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { PageHero } from '@/components/site/misc';
import { ContactForm } from '@/components/site/ContactForm';
import { getPageSeo } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { isLocale, pick, pageIntro } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? buildMetadata({ locale, path: '/contact', pageKey: 'contact' }) : {};
}

export default async function ContactPage({ params }: Props) {
  const { locale, t, settings } = await ctx(params);
  const seo = await getPageSeo('contact');
  const b = settings.business || {};
  const title = pick(seo, 'title', locale) || t.contact;
  const rows = [
    { Icon: MapPin, label: t.address, value: <>{pick(b, 'address', locale)}</> },
    { Icon: Phone, label: t.phone, value: <><a href={`tel:${b.phone_primary}`} className="hover:underline">{b.phone_primary}</a>{b.phone_alt ? <>, <a href={`tel:${b.phone_alt}`} className="hover:underline">{b.phone_alt}</a></> : null}</> },
    { Icon: MessageCircle, label: t.whatsapp, value: <a href={`https://wa.me/${b.whatsapp}`} target="_blank" rel="noopener noreferrer" className="hover:underline">+{b.whatsapp}</a> },
    { Icon: Mail, label: t.email, value: <><a href={`mailto:${b.email}`} className="hover:underline">{b.email}</a>{b.email_sales ? <><br /><a href={`mailto:${b.email_sales}`} className="hover:underline">{b.email_sales}</a></> : null}</> },
    { Icon: Clock, label: t.hours, value: <>{pick(b, 'hours', locale)}</> },
  ];
  return (
    <>
      <PageHero locale={locale} title={title} image={seo?.og_image} intro={pageIntro(seo, locale)} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      <div className="container-x grid gap-12 py-12 md:py-16 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <ul className="divide-y divide-sand-200 border-y border-sand-200">
            {rows.map(({ Icon, label, value }) => (
              <li key={label} className="flex gap-4 py-5">
                <Icon aria-hidden className="mt-1 size-5 shrink-0 text-forest-700" />
                <div><p className="text-sm text-ink-500">{label}</p><p className="mt-0.5 text-lg text-ink-900">{value}</p></div>
              </li>
            ))}
          </ul>
          {b.map_embed_url && /^https:\/\/(www\.)?google\.com\/maps\/embed/.test(b.map_embed_url) ? (
            <iframe src={b.map_embed_url} title={t.address} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="mt-8 aspect-[4/3] w-full rounded-[var(--radius-card)] border-0" />
          ) : null}
        </div>
        <div className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-lift)] md:p-8">
          <h2 className="mb-6 text-2xl font-bold text-forest-950">{t.sendMessage}</h2>
          <ContactForm t={t} />
        </div>
      </div>
    </>
  );
}
