import Link from 'next/link';
import { ChevronRight, Plus } from 'lucide-react';
import { Img } from './Img';
import { lp, type Locale } from '@/lib/i18n';

export function JsonLd({ data }: { data: unknown }) {
  // JSON.stringify output is escaped for </script> so CMS text cannot break out of the tag.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

export function Breadcrumbs({ locale, items, tone = 'dark' }: { locale: Locale; items: { label: string; href?: string }[]; tone?: 'dark' | 'light' }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className={`flex flex-wrap items-center gap-1 text-sm ${tone === 'dark' ? 'text-white/70' : 'text-ink-500'}`}>
        {items.map((it, n) => (
          <li key={n} className="flex items-center gap-1">
            {n > 0 ? <ChevronRight aria-hidden className="size-3.5 opacity-60" /> : null}
            {it.href ? <Link href={lp(locale, it.href)} className={tone === 'dark' ? 'hover:text-white' : 'hover:text-forest-800'}>{it.label}</Link> : <span aria-current="page" className={tone === 'dark' ? 'text-white' : 'text-ink-900'}>{it.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function breadcrumbLd(base: string, locale: Locale, items: { label: string; href?: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, n) => ({ '@type': 'ListItem', position: n + 1, name: it.label, ...(it.href ? { item: `${base}${lp(locale, it.href)}` } : {}) })),
  };
}

/** Inner-page masthead. With an image it becomes a photographic banner; without, a quiet forest band. */
export function PageHero({ title, intro, image, crumbs, locale, children }: { title: string; intro?: string | null; image?: string | null; crumbs: { label: string; href?: string }[]; locale: Locale; children?: React.ReactNode }) {
  return (
    <section className="relative isolate overflow-hidden bg-forest-900 text-white">
      {image ? (
        <>
          <Img src={image} alt="" sizes="100vw" priority className="absolute inset-0 -z-20" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-forest-950/95 via-forest-950/60 to-forest-950/40" />
        </>
      ) : (
        <div aria-hidden className="absolute -right-24 -top-24 -z-10 size-[28rem] rounded-full bg-forest-800" />
      )}
      <div className={`container-x ${image ? 'pb-14 pt-28 md:pb-20 md:pt-40' : 'pb-12 pt-10 md:pb-16 md:pt-14'}`}>
        <Breadcrumbs locale={locale} items={crumbs} />
        <h1 className="mt-4 max-w-4xl text-[2.2rem] font-bold md:text-[3.25rem]">{title}</h1>
        {intro ? <p className="mt-4 max-w-2xl text-lg text-white/80">{intro}</p> : null}
        {children}
      </div>
    </section>
  );
}

export function FaqList({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="divide-y divide-sand-200 border-y border-sand-200">
      {items.map((f, n) => (
        <details key={n} className="group py-1">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-4 text-left text-lg font-semibold text-forest-950 [&::-webkit-details-marker]:hidden">
            {f.q}
            <Plus aria-hidden className="mt-1 size-5 shrink-0 text-forest-700 transition-transform duration-300 group-open:rotate-45" />
          </summary>
          <p className="max-w-3xl pb-5 text-ink-700">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

export function Html({ html, className = '' }: { html: string | null | undefined; className?: string }) {
  if (!html) return null;
  // Content is sanitized on save (see lib/server/sanitize.ts) and the seed was cleaned at import.
  return <div className={`prose-vc ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function ListBlock({ title, items, tone = 'plus' }: { title: string; items: string[]; tone?: 'plus' | 'minus' }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="text-lg font-bold text-forest-950">{title}</h3>
      <ul className="mt-3 space-y-2">
        {items.map((it, n) => (
          <li key={n} className="flex gap-3 text-ink-700">
            <span aria-hidden className={`mt-2.5 size-1.5 shrink-0 rounded-full ${tone === 'plus' ? 'bg-forest-600' : 'bg-ember-500'}`} />
            {it}
          </li>
        ))}
      </ul>
    </div>
  );
}
