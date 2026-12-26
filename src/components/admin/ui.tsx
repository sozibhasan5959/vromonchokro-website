import Link from 'next/link';
import { cn } from '@/lib/cn';
import { dmy } from '@/lib/dates';

export const inputCls = 'w-full rounded-md border border-ink-100 bg-white px-3 py-2 text-[15px] text-ink-900 outline-none transition focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20 disabled:bg-sand-100 aria-[invalid=true]:border-ember-600';
export const btn = {
  primary: 'inline-flex items-center justify-center gap-2 rounded-md bg-forest-800 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-900 disabled:opacity-60',
  secondary: 'inline-flex items-center justify-center gap-2 rounded-md border border-ink-100 bg-white px-4 py-2 text-sm font-semibold text-ink-900 hover:border-forest-600 disabled:opacity-60',
  danger: 'inline-flex items-center justify-center gap-2 rounded-md border border-ember-600/40 bg-white px-4 py-2 text-sm font-semibold text-ember-700 hover:bg-ember-50 disabled:opacity-60',
  ghost: 'inline-flex items-center justify-center rounded-md p-2 text-ink-500 hover:bg-sand-100 hover:text-ink-900 disabled:opacity-40',
};

export function PageTitle({ title, sub, actions }: { title: string; sub?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-forest-950">{title}</h1>
        {sub ? <p className="mt-1 text-sm text-ink-500">{sub}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Card({ className, children, title }: { className?: string; children: React.ReactNode; title?: string }) {
  return (
    <section className={cn('min-w-0 rounded-xl border border-ink-100 bg-white p-5', className)}>
      {title ? <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-ink-500">{title}</h2> : null}
      {children}
    </section>
  );
}

const STATUS_STYLE: Record<string, string> = {
  published: 'bg-forest-100 text-forest-800', draft: 'bg-sand-200 text-ink-700', scheduled: 'bg-river-100 text-river-800', archived: 'bg-ink-100 text-ink-500',
  new: 'bg-ember-50 text-ember-700', contacted: 'bg-river-100 text-river-800', follow_up: 'bg-sand-200 text-ink-700', confirmed: 'bg-forest-100 text-forest-800', cancelled: 'bg-ink-100 text-ink-500',
  active: 'bg-forest-100 text-forest-800', unsubscribed: 'bg-ink-100 text-ink-500',
  pending: 'bg-amber-100 text-amber-800', completed: 'bg-river-100 text-river-800', unpaid: 'bg-ember-50 text-ember-700', partial: 'bg-amber-100 text-amber-800',
  paid: 'bg-forest-100 text-forest-800', refunded: 'bg-ink-100 text-ink-500', verified: 'bg-forest-100 text-forest-800', rejected: 'bg-ink-100 text-ink-500',
  initiated: 'bg-sand-200 text-ink-700', failed: 'bg-ember-50 text-ember-700', 'not paid yet': 'bg-ember-600 text-white',
};
export function Badge({ value }: { value: string }) {
  return <span className={cn('inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize', STATUS_STYLE[value] || 'bg-sand-100 text-ink-700')}>{value.replace('_', '-')}</span>;
}

export function Pager({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-end gap-2 text-sm">
      {page > 1 ? <Link className={btn.secondary} href={href(page - 1)}>Previous</Link> : null}
      <span className="px-2 text-ink-500">Page {page} of {pages}</span>
      {page < pages ? <Link className={btn.secondary} href={href(page + 1)}>Next</Link> : null}
    </nav>
  );
}

export function fmtDate(v: string | null | undefined, time = false) {
  if (!v) return '–';
  const [d, t] = String(v).split(' ');
  return time && t ? `${dmy(d)} ${t.slice(0, 5)}` : dmy(d);
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-ink-100 bg-white p-10 text-center text-ink-500">{children}</div>;
}
