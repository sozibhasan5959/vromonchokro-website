'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Loader2, Play } from 'lucide-react';
import { IntroScene } from '@/components/site/IntroScene';
import { OfferPopup, type PopupOffer, type PopupPicks } from '@/components/site/OfferPopup';
import { cn } from '@/lib/cn';
import { LIMITS, type Welcome } from '@/lib/welcome';
import { ApiError, useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

type Labels = React.ComponentProps<typeof OfferPopup>['labels'];
type Draft = Omit<Welcome, 'intro_seconds' | 'popup_seconds' | 'popup_delay'> & { intro_seconds: string; popup_seconds: string; popup_delay: string };

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="inline-flex items-center gap-2.5 rounded-full text-sm font-semibold text-ink-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest-700">
      <span>{on ? 'On' : 'Off'}</span>
      <span aria-hidden className={cn('relative h-7 w-12 rounded-full transition-colors', on ? 'bg-forest-800' : 'bg-ink-300')}>
        <span className={cn('absolute left-1 top-1 size-5 rounded-full bg-white shadow transition-transform', on && 'translate-x-5')} />
      </span>
    </button>
  );
}

function Choice<T extends string>({ legend, value, options, onChange }: { legend: string; value: T; options: { v: T; l: string; d?: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-ink-700">{legend}</legend>
      <div className="grid gap-2">
        {options.map((o) => (
          <label key={o.v} className={cn('flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition', value === o.v ? 'border-forest-700 bg-forest-50' : 'border-ink-100 hover:border-ink-300')}>
            <input type="radio" name={legend} checked={value === o.v} onChange={() => onChange(o.v)} className="mt-0.5 size-4 accent-forest-800" />
            <span><span className="font-semibold text-ink-900">{o.l}</span>{o.d ? <span className="block text-xs text-ink-500">{o.d}</span> : null}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Seconds({ id, label, value, quick, min, max, step, zero, help, error, onChange }: {
  id: string; label: string; value: string; quick: number[]; min: number; max: number; step: number; zero?: string; help?: string; error?: string; onChange: (v: string) => void;
}) {
  const chip = (on: boolean) => cn('rounded-full border px-3 py-1.5 text-sm font-semibold transition', on ? 'border-forest-800 bg-forest-800 text-white' : 'border-ink-100 bg-white text-ink-700 hover:border-ink-300');
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-ink-700">{label}</label>
      <div className="flex flex-wrap items-center gap-2">
        {quick.map((q) => <button key={q} type="button" aria-pressed={value === String(q)} onClick={() => onChange(String(q))} className={chip(value === String(q))}>{q} sec</button>)}
        {zero ? <button type="button" aria-pressed={value === '0'} onClick={() => onChange('0')} className={chip(value === '0')}>{zero}</button> : null}
        <span className="inline-flex items-center gap-2 text-sm text-ink-700">
          <input id={id} type="number" inputMode="decimal" min={zero ? 0 : min} max={max} step={step} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error || undefined} className={cn(inputCls, 'w-24')} />seconds
        </span>
      </div>
      {error ? <p className="mt-1.5 text-xs font-medium text-ember-700">{error}</p> : help ? <p className="mt-1.5 text-xs text-ink-500">{help}</p> : null}
    </div>
  );
}

function Panel({ title, sub, on, onToggle, children, foot }: { title: string; sub: string; on: boolean; onToggle: (v: boolean) => void; children: React.ReactNode; foot: React.ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col rounded-xl border border-ink-100 bg-white">
      <div className="flex items-start justify-between gap-4 border-b border-ink-100 p-5">
        <div><h2 className="text-lg font-bold text-forest-950">{title}</h2><p className="mt-0.5 text-sm text-ink-500">{sub}</p></div>
        <Switch on={on} onChange={onToggle} label={title} />
      </div>
      {on ? <div className="space-y-6 p-5">{children}</div> : <p className="p-5 text-sm text-ink-500">Switched off. Visitors do not see it.</p>}
      {on ? <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-ink-100 p-5">{foot}</div> : null}
    </section>
  );
}

export function WelcomeForm({ initial, offer, picks, labels, logo }: { initial: Welcome; offer: (PopupOffer & { id: number }) | null; picks: PopupPicks | null; labels: Labels; logo?: string }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [c, setC] = useState<Draft>(() => ({
    ...initial, intro_seconds: String(initial.intro_seconds), popup_delay: String(initial.popup_delay),
    popup_seconds: String(initial.popup_seconds ?? (offer && initial.popup_mode !== 'picks' ? 8 : 12)),
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState<'' | 'intro' | 'popup'>('');
  const [round, setRound] = useState(0);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setC((x) => ({ ...x, [k]: v }));

  const introSecs = Math.min(LIMITS.intro.max, Math.max(LIMITS.intro.min, Number(c.intro_seconds) || 3));
  const useOffer = offer && (c.popup_mode === 'auto' || c.popup_mode === 'offer') ? offer : null;
  const usePicks = !useOffer && (c.popup_mode === 'auto' || c.popup_mode === 'picks') ? picks : null;

  useEffect(() => {
    if (show !== 'intro') return;
    const id = setTimeout(() => setShow(''), introSecs * 1000 + 100);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setShow(''); };
    addEventListener('keydown', key);
    return () => { clearTimeout(id); removeEventListener('keydown', key); };
  }, [show, introSecs, round]);
  const play = (w: 'intro' | 'popup') => { setRound((r) => r + 1); setShow(w); };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const bad: Record<string, string> = {};
    const check = (k: 'intro_seconds' | 'popup_seconds' | 'popup_delay', min: number, max: number, zero = false) => {
      const n = Number(c[k]);
      if (c[k].trim() === '' || !Number.isFinite(n) || ((n < min || n > max) && !(zero && n === 0))) bad[k] = `Write a number from ${min} to ${max}`;
    };
    check('intro_seconds', LIMITS.intro.min, LIMITS.intro.max);
    check('popup_seconds', LIMITS.popup.min, LIMITS.popup.max, true);
    check('popup_delay', LIMITS.delay.min, LIMITS.delay.max);
    setErrors(bad);
    if (Object.keys(bad).length) { toast('Please check the seconds', 'error'); return; }
    setBusy(true);
    try {
      await api('/api/erp/settings/appearance', { method: 'PUT', body: c });
      toast('Saved. The website uses it now.');
      router.refresh();
    } catch (err) {
      const x = err as ApiError; setErrors(x.details || {}); toast(x.message, 'error');
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={save} noValidate>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Logo animation" sub="The moving logo while the website opens." on={c.intro_mode !== 'off'} onToggle={(v) => set('intro_mode', v ? 'every_load' : 'off')}
          foot={<><button type="button" className={btn.secondary} onClick={() => play('intro')}><Play className="size-4" />Preview logo animation</button><span className="text-xs text-ink-500">Click or Esc skips it, here and on the website.</span></>}>
          <Seconds id="w-intro" label="How long it stays" value={c.intro_seconds} quick={[2, 3, 4, 5]} {...LIMITS.intro} step={0.5} error={errors.intro_seconds} onChange={(v) => set('intro_seconds', v)}
            help={introSecs > 5 ? 'More than 5 seconds makes many visitors leave before they see the website.' : 'From 1 to 15 seconds. 3 is a good length.'} />
          <Choice legend="How it looks" value={c.intro_style} onChange={(v) => set('intro_style', v)} options={[
            { v: 'full', l: 'Full animation', d: 'The hiker walks over the hills, with birds and a golden light.' },
            { v: 'walk', l: 'Only the hiker', d: 'The hiker walks in, no birds or light.' },
            { v: 'simple', l: 'Simple logo', d: logo ? 'Your website logo fades in.' : 'The logo fades in, nothing walks.' },
          ]} />
          <Choice legend="When the logo shows" value={c.intro_mode === 'session' ? 'session' : 'every_load'} onChange={(v) => set('intro_mode', v)} options={[
            { v: 'every_load', l: 'Every time the site is opened or refreshed' }, { v: 'session', l: 'Once per visit' },
          ]} />
          <Choice legend="Logo on which pages" value={c.intro_pages} onChange={(v) => set('intro_pages', v)} options={[
            { v: 'all', l: 'Any page they open first', d: 'Never on a guest’s own booking and payment page.' }, { v: 'home', l: 'Only the homepage' },
          ]} />
        </Panel>

        <Panel title="Popup" sub="The offer or package cards in the middle of the screen." on={c.popup_mode !== 'off'} onToggle={(v) => set('popup_mode', v ? 'auto' : 'off')}
          foot={useOffer || usePicks
            ? <button type="button" className={btn.secondary} onClick={() => play('popup')}><Play className="size-4" />Preview popup</button>
            : <p className="text-sm font-medium text-ember-700">Nothing to show with this choice yet.</p>}>
          <Seconds id="w-popup" label="How long it stays" value={c.popup_seconds} quick={[5, 8, 12, 20]} {...LIMITS.popup} step={1} zero="Until they close it" error={errors.popup_seconds} onChange={(v) => set('popup_seconds', v)}
            help="From 3 to 120 seconds, or 0 to stay until closed. The clock stops while the mouse is on the popup." />
          <Seconds id="w-delay" label="How long to wait before it comes" value={c.popup_delay} quick={[0, 3, 5, 10]} {...LIMITS.delay} step={0.5} error={errors.popup_delay} onChange={(v) => set('popup_delay', v)}
            help="Counted after the logo animation ends." />
          <Choice legend="What it shows" value={c.popup_mode === 'off' ? 'auto' : c.popup_mode} onChange={(v) => set('popup_mode', v)} options={[
            { v: 'auto', l: 'The offer, or packages when there is no offer' }, { v: 'offer', l: 'Only the offer' },
            { v: 'picks', l: 'Only packages', d: 'Up to 3: the ones marked “Featured” come first.' },
          ]} />
          <p className="rounded-lg bg-sand-100 px-3 py-2.5 text-sm text-ink-700">
            {offer ? <>Offer set as popup: <Link href={`/erp/r/offers/${offer.id}`} className="font-semibold underline">{offer.title}</Link></>
              : <>No offer is set as popup. Open an offer in <Link href="/erp/r/offers" className="font-semibold underline">Offers</Link> and tick “Show as popup after the logo intro”.</>}
          </p>
          <Choice legend="How often one visitor sees it" value={c.popup_repeat} onChange={(v) => set('popup_repeat', v)} options={[
            { v: 'visit', l: 'Once per visit' }, { v: 'day', l: 'Once a day' }, { v: 'every', l: 'Every time the site is opened or refreshed' },
          ]} />
          <Choice legend="Popup on which pages" value={c.popup_pages} onChange={(v) => set('popup_pages', v)} options={[
            { v: 'all', l: 'Any page they open first', d: 'Never on booking and payment pages.' }, { v: 'home', l: 'Only the homepage' },
          ]} />
        </Panel>
      </div>
      <div className="mt-6 flex justify-end"><button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Save</button></div>

      {show === 'intro' ? <div key={round} data-testid="intro-preview"><IntroScene seconds={introSecs} look={c.intro_style} label="" logo={logo} onClick={() => setShow('')} /></div> : null}
      {show === 'popup' && (useOffer || usePicks) ? (
        <OfferPopup key={round} offer={useOffer || undefined} picks={usePicks || undefined} seconds={Number(c.popup_seconds) || 0} labels={labels} preview={() => setShow('')} />
      ) : null}
    </form>
  );
}
