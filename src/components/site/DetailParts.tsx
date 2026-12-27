import type { ReactNode } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { QuestionForm } from './QuestionForm';
import type { Dict } from '@/lib/dictionary';
import type { Locale } from '@/lib/i18n';

/** Pieces shared by the houseboat, resort and tour pages, so all three look and work the same. */
export const h2Cls = 'mb-5 flex items-center gap-3 text-2xl font-bold text-forest-950 after:h-px after:flex-1 after:bg-sand-200';

export type Stat = { icon: ReactNode; label: string; value: string };
export function StatRow({ stats, en }: { stats: Stat[]; en: boolean }) {
  if (!stats.length) return null;
  return (
    <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]" data-testid="hb-stats">
      {stats.map((s, i) => (
        <div key={i} className="flex min-w-0 items-center gap-2.5 rounded-2xl bg-white p-3 ring-1 ring-sand-200 sm:gap-3 sm:p-4">
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-forest-950 text-amber-200 [&_svg]:size-5">{s.icon}</span>
          <div className="min-w-0"><dt className={`text-xs font-semibold text-ink-500 ${en ? 'uppercase tracking-wide' : ''}`}>{s.label}</dt><dd className="break-words font-bold leading-snug text-forest-950">{s.value}</dd></div>
        </div>
      ))}
    </dl>
  );
}

export function SectionNav({ name, items }: { name: string; items: { href: string; label: string }[] }) {
  if (items.length < 2) return null;
  return (
    <nav aria-label={name} className="sticky top-[4.5rem] z-30 mt-8 border-y border-sand-200 bg-paper/95 backdrop-blur lg:top-20 xl:top-24">
      <ul className="container-x flex gap-6 overflow-x-auto text-sm font-semibold text-ink-700">
        {items.map((x) => <li key={x.href}><a href={x.href} className="block whitespace-nowrap border-b-2 border-transparent py-3.5 hover:border-ember-500 hover:text-forest-950">{x.label}</a></li>)}
      </ul>
    </nav>
  );
}

/** Dark panel near the end: call, WhatsApp and the question form. */
export function HelpPanel({ locale, t, text, itemType, itemSlug, itemTitle, phone, whatsapp }: {
  locale: Locale; t: Dict; text: string; itemType: 'tour' | 'resort' | 'houseboat'; itemSlug: string; itemTitle: string; phone: string; whatsapp: string;
}) {
  return (
    <section className="grid gap-6 overflow-hidden rounded-3xl bg-forest-950 p-6 text-white md:grid-cols-[1fr_minmax(0,26rem)] md:p-10" data-testid="property-help">
      <div>
        <h2 className="text-2xl font-bold">{t.pvHelpTitle}</h2>
        <p className="mt-2 max-w-md text-white/75">{text}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <a href={`tel:${phone}`} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-forest-950 hover:bg-sand-100"><Phone aria-hidden className="size-4" />{t.call}</a>
          <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(itemTitle)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-sm font-bold text-white ring-1 ring-white/25 hover:bg-white/20"><MessageCircle aria-hidden className="size-4" />{t.whatsapp}</a>
        </div>
      </div>
      <div className="rounded-2xl bg-white p-5 text-ink-900">
        <QuestionForm locale={locale} t={t} itemType={itemType} itemSlug={itemSlug} itemTitle={itemTitle} whatsapp={whatsapp} />
      </div>
    </section>
  );
}
