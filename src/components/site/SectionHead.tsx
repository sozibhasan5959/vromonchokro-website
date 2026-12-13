import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/cn';

type Props = {
  title: string;
  subtitle?: string | null;
  href?: string | null;
  linkLabel?: string | null;
  tone?: 'light' | 'dark';
  as?: 'h1' | 'h2';
  className?: string;
  /** Centered heading with the link underneath (home page style). */
  center?: boolean;
  /** Small pill above the title. */
  kicker?: string | null;
};

export function SectionHead({ title, subtitle, href, linkLabel, tone = 'light', as: H = 'h2', className, center, kicker }: Props) {
  const external = href ? /^https?:/.test(href) : false;
  if (center) {
    return (
      <div className={cn('mx-auto mb-10 max-w-3xl text-center md:mb-12', className)}>
        {kicker ? <p className={cn('mb-4 inline-flex rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider', tone === 'dark' ? 'bg-white/10 text-forest-200' : 'bg-forest-50 text-forest-700')}>{kicker}</p> : null}
        <H className={cn('text-[1.9rem] font-extrabold md:text-[2.5rem]', tone === 'dark' ? 'text-white' : 'text-ink-900')}>{title}</H>
        {subtitle ? <p className={cn('mt-3 text-base md:text-lg', tone === 'dark' ? 'text-white/75' : 'text-ink-500')}>{subtitle}</p> : null}
      </div>
    );
  }
  return (
    <div className={cn('mb-8 flex flex-col gap-4 md:mb-10 md:flex-row md:items-end md:justify-between', className)}>
      <div className="max-w-2xl">
        {kicker ? <p className={cn('mb-2 text-xs font-bold uppercase tracking-wider', tone === 'dark' ? 'text-forest-200' : 'text-forest-700')}>{kicker}</p> : null}
        <H className={cn('text-[1.75rem] font-extrabold md:text-[2.25rem]', tone === 'dark' ? 'text-white' : 'text-ink-900')}>{title}</H>
        {subtitle ? <p className={cn('mt-3 text-lg', tone === 'dark' ? 'text-forest-100/85' : 'text-ink-500')}>{subtitle}</p> : null}
      </div>
      {href && linkLabel ? (
        <Link
          href={href}
          {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          className={cn(
            'group inline-flex shrink-0 items-center gap-1.5 self-start text-sm font-bold md:self-auto',
            tone === 'dark' ? 'text-forest-200 hover:text-white' : 'text-forest-700 hover:text-forest-800',
          )}
        >
          {linkLabel}
          <ArrowUpRight aria-hidden className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
      ) : null}
    </div>
  );
}
