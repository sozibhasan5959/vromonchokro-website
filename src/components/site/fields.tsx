import { cn } from '@/lib/cn';

export function Field({ label, error, children, className, htmlFor }: { label: string; error?: string; children: React.ReactNode; className?: string; htmlFor: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-sm font-semibold text-ink-700">{label}</label>
      {children}
      {error ? <p id={`${htmlFor}-err`} className="text-sm text-ember-700">{error}</p> : null}
    </div>
  );
}

export const inputCls = (error?: string) =>
  cn(
    'w-full rounded-md border bg-white px-3.5 py-2.5 text-base text-ink-900 outline-none transition-colors placeholder:text-ink-300 focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20',
    error ? 'border-ember-600' : 'border-sand-300',
  );
