'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Eye, EyeOff, Loader2, Palette, UserRound } from 'lucide-react';
import { THEME_PRESETS, themeScales, whiteContrast, type Customize } from '@/lib/theme';
import { cn } from '@/lib/cn';
import { useAdmin } from './AdminProvider';
import { btn, Card, inputCls } from './ui';

function MiniSite({ primary, accent, label = 'Book' }: { primary: string; accent: string; label?: string }) {
  const s = themeScales(primary, accent);
  return (
    <div className="overflow-hidden rounded-lg ring-1 ring-black/10" aria-hidden>
      <div className="flex items-center justify-between px-3 py-2" style={{ background: s.forest[900] }}>
        <span className="text-[11px] font-bold text-white">ভ্রমণচক্র</span>
        <span className="flex items-center gap-2">
          <i className="h-1 w-4 rounded bg-white/60" />
          <span className="whitespace-nowrap rounded px-2 py-1 text-[9px] font-bold text-white" style={{ background: s.ember[600] }}>{label}</span>
        </span>
      </div>
      <div className="space-y-1.5 bg-[#fbfaf7] px-3 py-2.5">
        <i className="block h-2 w-2/3 rounded" style={{ background: s.forest[800] }} />
        <i className="block h-1.5 w-full rounded bg-black/10" />
        <span className="flex items-center justify-between pt-1">
          <b className="text-[10px]" style={{ color: s.ember[600] }}>৳ 7,999</b>
          <i className="h-3 w-10 rounded-full" style={{ background: s.forest[100] }} />
        </span>
      </div>
    </div>
  );
}

export function CustomizeForm({ initial }: { initial: Customize }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [c, setC] = useState<Customize>(initial);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof Customize>(k: K, v: Customize[K]) => setC((x) => ({ ...x, [k]: v }));
  const lowMain = whiteContrast(c.primary) < 4.5;
  const lowAccent = whiteContrast(c.accent) < 3;

  async function save() {
    setSaving(true); setErrors({});
    try {
      await api('/api/erp/customize', { method: 'PUT', body: c });
      toast('Saved. The website now uses these colours and buttons.');
      router.refresh();
    } catch (e) {
      const err = e as Error & { details?: Record<string, string> };
      if (err.details && typeof err.details === 'object') setErrors(err.details);
      toast(err.message, 'error');
    } finally { setSaving(false); }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
      <Card title="Website colours">
        <div role="radiogroup" aria-label="Colour theme" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {THEME_PRESETS.map((p) => {
            const on = c.theme === p.key;
            return (
              <button key={p.key} type="button" role="radio" aria-checked={on} aria-label={p.name} data-theme={p.key}
                onClick={() => setC((x) => ({ ...x, theme: p.key, primary: p.primary, accent: p.accent }))}
                className={cn('relative rounded-xl border-2 p-2 text-left transition', on ? 'border-forest-600 bg-forest-50' : 'border-ink-100 hover:border-forest-200')}>
                <MiniSite primary={p.primary} accent={p.accent} />
                <span className="mt-2 flex items-center justify-between px-1 text-sm font-semibold text-ink-900">
                  {p.name}
                  {on ? <span className="grid size-5 place-items-center rounded-full bg-forest-800 text-white"><Check className="size-3.5" /></span> : null}
                </span>
              </button>
            );
          })}
        </div>

        <div className={cn('mt-5 rounded-xl border-2 p-4', c.theme === 'custom' ? 'border-forest-600 bg-forest-50' : 'border-dashed border-ink-100')}>
          <button type="button" role="radio" aria-checked={c.theme === 'custom'} onClick={() => set('theme', 'custom')} className="flex items-center gap-2 font-semibold text-ink-900">
            <Palette className="size-5 text-forest-700" />Your own colours
          </button>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {([['primary', 'Main colour (header, footer, headings)', lowMain], ['accent', 'Button colour (Book, prices)', lowAccent]] as const).map(([k, l, low]) => (
              <div key={k}>
                <label htmlFor={`c-${k}`} className="mb-1 block text-sm font-medium text-ink-700">{l}</label>
                <div className="flex items-center gap-2">
                  <input type="color" aria-label={`${l} picker`} value={c[k]} onChange={(e) => setC((x) => ({ ...x, theme: 'custom', [k]: e.target.value }))} className="h-10 w-14 cursor-pointer rounded-md border border-ink-100 bg-white p-1" />
                  <input id={`c-${k}`} className={cn(inputCls, 'font-mono uppercase')} value={c[k]} maxLength={7}
                    onChange={(e) => { const v = e.target.value.trim(); setC((x) => ({ ...x, theme: 'custom', [k]: v.startsWith('#') ? v : `#${v}` })); }} aria-invalid={!!errors[k] || low} />
                </div>
                {errors[k] ? <p className="mt-1 text-sm text-ember-700">{errors[k]}</p>
                  : low ? <p className="mt-1 text-sm text-ember-700">Too light for white text. Pick a darker colour.</p> : null}
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-ink-500">Lighter and darker shades are made automatically. The site checks that white text stays readable.</p>
        </div>
      </Card>

      <div className="space-y-6">
        <Card title="Preview">
          <div className="origin-top scale-100"><MiniSite primary={c.primary} accent={c.accent} label={c.book_label_en || 'Book a Trip'} /></div>
        </Card>
        <Card title="Header buttons">
          <div className="space-y-5">
            <div className="space-y-2">
              <b className="text-sm text-ink-900">Main button</b>
              <input className={inputCls} value={c.book_label_bn} onChange={(e) => set('book_label_bn', e.target.value)} placeholder="ট্রিপ বুক করুন" aria-label="Main button label (Bangla)" maxLength={40} />
              <input className={inputCls} value={c.book_label_en} onChange={(e) => set('book_label_en', e.target.value)} placeholder="Book a Trip" aria-label="Main button label (English)" maxLength={40} />
              <input className={inputCls} value={c.book_url} onChange={(e) => set('book_url', e.target.value)} placeholder="/book" aria-label="Main button link" aria-invalid={!!errors.book_url} />
              {errors.book_url ? <p className="text-sm text-ember-700">{errors.book_url}</p> : <p className="text-xs text-ink-500">Empty = the booking page. Example: /offers or /tours/sundarban-tour.</p>}
            </div>
            <div className="space-y-2 border-t border-ink-100 pt-4">
              <div className="flex items-center justify-between">
                <b className="flex items-center gap-1.5 text-sm text-ink-900"><UserRound className="size-4" />Person icon (find my booking)</b>
                <button type="button" onClick={() => set('show_track', !c.show_track)} aria-pressed={c.show_track} aria-label={`${c.show_track ? 'Hide' : 'Show'} My booking link`}
                  className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1', c.show_track ? 'bg-forest-50 text-forest-800 ring-forest-200' : 'bg-sand-100 text-ink-500 ring-ink-100')}>
                  {c.show_track ? <Eye className="size-4" /> : <EyeOff className="size-4" />}{c.show_track ? 'Shown' : 'Hidden'}
                </button>
              </div>
              <input className={inputCls} value={c.track_label_bn} onChange={(e) => set('track_label_bn', e.target.value)} placeholder="আমার বুকিং" aria-label="My booking label (Bangla)" maxLength={40} />
              <input className={inputCls} value={c.track_label_en} onChange={(e) => set('track_label_en', e.target.value)} placeholder="My booking" aria-label="My booking label (English)" maxLength={40} />
            </div>
            <p className="text-xs text-ink-500">The two names are what the icon says when someone points at it. Menu items are edited in Menus.</p>
          </div>
        </Card>
        <Card title="Support button">
          <p className="mb-3 text-sm text-ink-500">What opens when a guest presses Support at the bottom of the website.</p>
          <ul className="space-y-1">
            {([['support_ai', 'AI assistant'], ['support_call', 'Phone call'], ['support_messenger', 'Messenger'], ['support_whatsapp', 'WhatsApp']] as const).map(([k, l]) => (
              <li key={k}><button type="button" aria-pressed={c[k]} aria-label={`${c[k] ? 'Hide' : 'Show'} ${l}`} onClick={() => set(k, !c[k])} className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-sm font-semibold text-ink-900 hover:bg-sand-100">{l}<span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1', c[k] ? 'bg-forest-50 text-forest-800 ring-forest-200' : 'bg-sand-100 text-ink-500 ring-ink-100')}>{c[k] ? <Eye className="size-4" /> : <EyeOff className="size-4" />}{c[k] ? 'Shown' : 'Hidden'}</span></button></li>
            ))}
          </ul>
        </Card>
        <button type="button" className={cn(btn.primary, 'w-full py-3 text-base')} onClick={save} disabled={saving || lowMain || lowAccent}>{saving ? <Loader2 className="size-4 animate-spin" /> : null}Save</button>
      </div>
    </div>
  );
}
