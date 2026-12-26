import Image from 'next/image';
import Link from 'next/link';
import { Mail, MapPin, Phone, Clock } from 'lucide-react';
import { FacebookIcon as Facebook, InstagramIcon as Instagram, YoutubeIcon as Youtube, TiktokIcon as Tiktok } from './brand-icons';
import { digits, lp, pick, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';
import type { Row } from '@/lib/repos/content';
import { DeveloperCredit } from './developer-credit/DeveloperCredit';

type Props = { locale: Locale; t: Dict; menu: Record<string, Row[]>; business: Row; social: Row; footer: Row; logo?: string };

export function Footer({ locale, t, menu, business, social, footer, logo }: Props) {
  const col = (key: string, title: string) =>
    menu[key]?.length ? (
      <div>
        <h2 className="text-base font-bold text-white">{title}</h2>
        <ul className="mt-4 space-y-2.5">
          {menu[key].map((m) => (
            <li key={m.id}>
              <Link prefetch={false} href={lp(locale, m.url)} className="inline-flex items-center gap-2 text-white/80 hover:text-white">{pick(m, 'badge', locale) ? <span className="rounded bg-ember-600 px-1.5 py-0.5 text-[0.6rem] font-bold uppercase tracking-wider text-white">{pick(m, 'badge', locale)}</span> : null}{pick(m, 'label', locale)}</Link>
            </li>
          ))}
        </ul>
      </div>
    ) : null;
  const socials = [
    { href: social.facebook, Icon: Facebook, label: 'Facebook' },
    { href: social.instagram, Icon: Instagram, label: 'Instagram' },
    { href: social.youtube, Icon: Youtube, label: 'YouTube' },
    { href: social.tiktok, Icon: Tiktok, label: 'TikTok' },
  ].filter((s) => s.href);
  const year = new Date().getFullYear();

  return (
    <footer className="bg-forest-950 text-white">
      <div className="container-x grid gap-12 py-16 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.4fr]">
        <div>
          <Image src={logo || '/brand/logo-white.png'} unoptimized={!!logo} alt={pick(business, 'name', locale)} width={180} height={76} className="h-14 w-auto" />
          <p className="mt-5 max-w-xs text-white/70">{pick(footer, 'about', locale)}</p>
          {socials.length ? (
            <ul className="mt-6 flex gap-2" aria-label={t.followUs}>
              {socials.map(({ href, Icon, label }) => (
                <li key={label}>
                  <a href={href} target="_blank" rel="noopener noreferrer" className="grid size-10 place-items-center rounded-full bg-white/10 text-white/85 transition-colors hover:bg-forest-700 hover:text-white">
                    <Icon aria-hidden className="size-4" />
                    <span className="sr-only">{label}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {col('footer_explore', t.explore)}
        {col('footer_company', t.company)}
        <div>
          <h2 className="text-base font-bold text-white">{t.contact}</h2>
          <ul className="mt-4 space-y-3.5 text-white/80">
            <li className="flex gap-3"><MapPin aria-hidden className="mt-1 size-4 shrink-0 text-forest-200" /><span>{pick(business, 'address', locale)}</span></li>
            <li className="flex gap-3"><Phone aria-hidden className="mt-1 size-4 shrink-0 text-forest-200" />
              <span><a href={`tel:${business.phone_primary}`} className="hover:text-white">{business.phone_primary}</a>{business.phone_alt ? <>, <a href={`tel:${business.phone_alt}`} className="hover:text-white">{business.phone_alt}</a></> : null}</span>
            </li>
            <li className="flex gap-3"><Mail aria-hidden className="mt-1 size-4 shrink-0 text-forest-200" />
              <span className="break-all"><a href={`mailto:${business.email}`} className="hover:text-white">{business.email}</a>{business.email_sales ? <><br /><a href={`mailto:${business.email_sales}`} className="hover:text-white">{business.email_sales}</a></> : null}</span>
            </li>
            <li className="flex gap-3"><Clock aria-hidden className="mt-1 size-4 shrink-0 text-forest-200" /><span>{pick(business, 'hours', locale)}</span></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col gap-3 py-6 text-sm text-white/60 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col items-center gap-2 text-center sm:flex-row sm:flex-wrap sm:text-left md:items-center">
            <p>© {digits(year, locale)} {pick(footer, 'copyright', locale)}</p>
            <span aria-hidden className="hidden text-white/25 sm:inline">|</span>
            <DeveloperCredit />
          </div>
          <ul className="flex gap-5">
            {(menu.footer_legal || []).map((m) => (
              <li key={m.id}><Link prefetch={false} href={lp(locale, m.url)} className="hover:text-white">{pick(m, 'label', locale)}</Link></li>
            ))}
          </ul>
        </div>
        <div className="container-x pb-5 text-right">
          {/* Plain <a>: no prefetch, so ordinary visits never request ERP pages. */}
          <a href="/erp/login" rel="nofollow" className="text-[0.7rem] text-white/30 hover:text-white/70">ERP Login</a>
        </div>
      </div>
    </footer>
  );
}
