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
};

export function SectionHead({ title, subtitle, href, linkLabel, tone = 'light', as: H = 'h2', className }: Props) {
  const external = href ? /^https?:/.test(href) : false;
  return (
    <div className={cn('mb-8 flex flex-col gap-4 md:mb-10 md:flex-row md:items-end md:justify-between', className)}>
      <div className="max-w-2xl">
        <H className={cn('text-[1.9rem] font-bold md:text-[2.5rem]', tone === 'dark' ? 'text-white' : 'text-forest-950')}>{title}</H>
        {subtitle ? <p className={cn('mt-3 text-lg', tone === 'dark' ? 'text-forest-100/85' : 'text-ink-500')}>{subtitle}</p> : null}
      </div>
      {href && linkLabel ? (
        <Link
          href={href}
          {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          className={cn(
            'group inline-flex shrink-0 items-center gap-1.5 self-start border-b pb-0.5 font-semibold md:self-auto',
            tone === 'dark' ? 'border-white/40 text-white hover:border-white' : 'border-forest-700/30 text-forest-800 hover:border-forest-800',
          )}
        >
          {linkLabel}
          <ArrowUpRight aria-hidden className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
      ) : null}
    </div>
  );
}
