import type { ReactNode } from 'react';
import { Breadcrumbs } from './misc';
import { CoverZoom, Gallery } from './Gallery';
import type { Locale } from '@/lib/i18n';

export type Fact = { icon: ReactNode; label: string; value?: string | null };

type Props = {
  locale: Locale;
  crumbs: { label: string; href?: string }[];
  eyebrow?: string | null;
  title: string;
  summary?: string | null;
  facts?: Fact[];
  images: string[];
  viewAllLabel: string;
  aside: ReactNode;
  children: ReactNode;
  related?: ReactNode;
  relatedTitle?: string;
  notice?: ReactNode;
};

/**
 * Shared, deliberately quiet detail layout for every bookable package (tours, events, visas, stays):
 * light masthead, one large photo that opens the lightbox, a fact row, a single reading column and a
 * plain booking card. Keeps the brand colours but drops the dark photo banner used on listing pages.
 */
export function PackageView({ locale, crumbs, eyebrow, title, summary, facts = [], images, viewAllLabel, aside, children, related, relatedTitle, notice }: Props) {
  const shown = facts.filter((f) => f.value || f.label);
  return (
    <article className="bg-paper" data-package-view>
      <header className="container-x pt-8 md:pt-12">
        <Breadcrumbs locale={locale} items={crumbs} tone="light" />
        {eyebrow ? <p className="mt-6 text-sm font-semibold tracking-wide text-ember-600">{eyebrow}</p> : <div className="mt-6" />}
        <h1 className="mt-2 max-w-4xl text-[2rem] font-bold leading-tight text-forest-950 md:text-[2.75rem]">{title}</h1>
        {summary ? <p className="mt-4 max-w-3xl text-lg leading-relaxed text-ink-700">{summary}</p> : null}
        {notice}
        {images.length ? (
          <div className="mt-8">
            <CoverZoom images={images} alt={title} viewAllLabel={viewAllLabel} className="aspect-[4/3] sm:aspect-[16/9] lg:aspect-[21/9]" />
            {images.length > 1 ? <Gallery images={images} alt={title} variant="strip" limit={6} className="mt-3" /> : null}
          </div>
        ) : null}
        {shown.length ? (
          <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-sand-200 bg-sand-200 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
            {shown.map((f, n) => (
              <div key={n} className="flex items-start gap-3 bg-white p-4">
                <span aria-hidden className="mt-0.5 text-forest-700 [&_svg]:size-5">{f.icon}</span>
                <div className="min-w-0">
                  <dt className="text-xs text-ink-500">{f.label}</dt>
                  <dd className="mt-0.5 font-semibold text-forest-950">{f.value}</dd>
                </div>
              </div>
            ))}
          </dl>
        ) : null}
      </header>

      <div className="container-x grid gap-12 py-12 pb-28 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16 lg:py-14">
        <div className="min-w-0 space-y-10 [&>section+section]:border-t [&>section+section]:border-sand-200 [&>section+section]:pt-10">{children}</div>
        <aside>{aside}</aside>
      </div>

      {related ? (
        <section className="border-t border-sand-200 py-14">
          <div className="container-x">
            <h2 className="mb-8 text-xl font-bold text-forest-950">{relatedTitle}</h2>
            {related}
          </div>
        </section>
      ) : null}
    </article>
  );
}

export function PvSection({ title, children, id }: { title?: string; children: ReactNode; id?: string }) {
  return (
    <section id={id}>
      {title ? <h2 className="mb-5 text-xl font-bold text-forest-950">{title}</h2> : null}
      {children}
    </section>
  );
}

const norm = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/[\s–—-]+/g, ' ').trim();

/** Items that the rich-text body does not already list, so the same list is never shown twice. */
export function notInHtml(items: string[], html: string | null | undefined): string[] {
  if (!html) return items;
  const body = norm(html);
  return items.filter((it) => !body.includes(norm(it)));
}
