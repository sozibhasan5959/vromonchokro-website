import Link from 'next/link';
import { headers } from 'next/headers';
import { Compass } from 'lucide-react';
import { getDict } from '@/lib/dictionary';
import { lp, type Locale } from '@/lib/i18n';

export default async function NotFound() {
  // not-found receives no params; infer the language from the requested path.
  const path = (await headers()).get('x-vc-path') || '';
  const locale: Locale = path === '/bn' || path.startsWith('/bn/') ? 'bn' : 'en';
  const t = getDict(locale);
  const links = [
    { href: '/tours', label: t.tours },
    { href: '/events', label: t.events },
    { href: '/houseboats', label: t.houseboats },
    { href: '/visa', label: t.visa },
    { href: '/contact', label: t.contact },
  ];
  return (
    <section className="container-x grid min-h-[60vh] place-items-center py-20 text-center">
      <div className="max-w-xl">
        <Compass aria-hidden className="mx-auto size-14 text-forest-700" />
        <p className="mt-6 font-display text-6xl font-bold text-forest-900">404</p>
        <h1 className="mt-3 text-3xl font-bold text-forest-950">{t.notFoundTitle}</h1>
        <p className="mt-3 text-ink-500">{t.notFoundText}</p>
        <ul className="mt-8 flex flex-wrap justify-center gap-2">
          {links.map((l) => <li key={l.href}><Link href={lp(locale, l.href)} className="inline-block rounded-full border border-sand-300 px-4 py-2 font-medium text-forest-900 hover:border-forest-700">{l.label}</Link></li>)}
        </ul>
        <Link href={lp(locale, '/')} className="mt-8 inline-block rounded-md bg-forest-800 px-6 py-3 font-semibold text-white hover:bg-forest-900">{t.backHome}</Link>
      </div>
    </section>
  );
}
