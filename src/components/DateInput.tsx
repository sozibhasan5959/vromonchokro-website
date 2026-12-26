'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { dhakaToday, dmy, parseDmy } from '@/lib/dates';

type Quick = { label: string; value: string };
type Props = {
  id?: string;
  /** Adds a hidden field with the YYYY-MM-DD value, for plain forms. */
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (iso: string) => void;
  min?: string; max?: string;
  className?: string;
  lang?: 'bn' | 'en';
  disabled?: boolean; required?: boolean;
  /** Shortcuts under the calendar, e.g. "Same day (day trip)". */
  quick?: Quick[];
  icon?: boolean;
  placeholder?: string;
  'aria-label'?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string; 'data-testid'?: string;
};

const TXT = {
  bn: { today: 'আজ', clear: 'মুছুন', open: 'ক্যালেন্ডার খুলুন', prev: 'আগের মাস', next: 'পরের মাস', loc: 'bn-BD' },
  en: { today: 'Today', clear: 'Clear', open: 'Open calendar', prev: 'Previous month', next: 'Next month', loc: 'en-GB' },
};
const shift = (ym: string, n: number) => { const d = new Date(`${ym}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
const addDay = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/**
 * Date field that always reads dd/mm/yyyy (a browser's own date box follows the computer's language, often mm/dd/yyyy).
 * Type the date or pick it on the calendar; the value given to forms and the server stays YYYY-MM-DD.
 */
export function DateInput({ id, name, value, defaultValue, onChange, min, max, className, lang = 'en', disabled, required, quick, icon = true, placeholder = 'dd/mm/yyyy', ...aria }: Props) {
  const L = TXT[lang];
  const [own, setOwn] = useState((defaultValue || '').slice(0, 10));
  const iso = value !== undefined ? value.slice(0, 10) : own;
  const [text, setText] = useState(dmy(iso));
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState('');
  const [today, setToday] = useState('');
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [touch, setTouch] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { setText(dmy(iso)); }, [iso]);
  useEffect(() => { setToday(dhakaToday()); setTouch(matchMedia('(pointer: coarse)').matches); }, []);

  function set(next: string) {
    if (value === undefined) setOwn(next);
    setText(dmy(next));
    if (next !== iso) onChange?.(next);
  }
  function type(raw: string) {
    let v = raw;
    // Slashes appear by themselves while typing: 28122026 → 28/12/2026.
    if (raw.length > text.length) {
      if (/^\d{2}$/.test(raw) || /^\d{1,2}\/\d{2}$/.test(raw)) v = `${raw}/`;
      else if (/^\d{3,8}$/.test(raw)) v = [raw.slice(0, 2), raw.slice(2, 4), raw.slice(4)].filter(Boolean).join('/');
    }
    setText(v);
    if (!v.trim()) { set(''); return; }
    const p = parseDmy(v);
    if (p) { set(p); setMonth(p.slice(0, 7)); }
  }
  function show() {
    if (disabled || open) return;
    const base = iso || (min && min > (today || dhakaToday()) ? min : today || dhakaToday());
    setMonth(base.slice(0, 7));
    setOpen(true);
  }
  function pick(d: string) { set(d); setOpen(false); input.current?.focus({ preventScroll: true }); }

  // The calendar floats above everything (also inside dialogs) and stays on screen.
  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      const r = wrap.current?.getBoundingClientRect();
      if (!r) return;
      const h = pop.current?.offsetHeight || 340, w = pop.current?.offsetWidth || 300;
      const below = r.bottom + 6 + h <= innerHeight || r.top < h + 6;
      setPos({ top: below ? Math.min(r.bottom + 6, Math.max(8, innerHeight - h - 8)) : r.top - h - 6, left: Math.max(8, Math.min(r.left, innerWidth - w - 8)) });
    };
    place();
    const outside = (e: Event) => { const t = e.target as Node; if (!wrap.current?.contains(t) && !pop.current?.contains(t)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); input.current?.focus({ preventScroll: true }); } };
    addEventListener('scroll', place, true); addEventListener('resize', place);
    document.addEventListener('pointerdown', outside); document.addEventListener('focusin', outside); document.addEventListener('keydown', key, true);
    return () => {
      removeEventListener('scroll', place, true); removeEventListener('resize', place);
      document.removeEventListener('pointerdown', outside); document.removeEventListener('focusin', outside); document.removeEventListener('keydown', key, true);
    };
  }, [open, month]);

  function gridKey(e: React.KeyboardEvent, d: string) {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!(e.key in step)) return;
    e.preventDefault();
    const to = addDay(d, step[e.key]);
    setMonth(to.slice(0, 7));
    requestAnimationFrame(() => pop.current?.querySelector<HTMLElement>(`[data-date="${to}"]`)?.focus());
  }

  const lead = month ? (new Date(`${month}-01T00:00:00Z`).getUTCDay() + 1) % 7 : 0; // week starts on Saturday
  const len = month ? new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate() : 0;
  const off = (d: string) => (!!min && d < min) || (!!max && d > max);
  const host = open && typeof document !== 'undefined' ? wrap.current?.closest('dialog') || document.body : null;

  return (
    <span ref={wrap} className="relative block w-full">
      <input {...aria} ref={input} id={id} type="text" inputMode={touch ? 'none' : 'numeric'} autoComplete="off" placeholder={placeholder} value={text} disabled={disabled} required={required}
        aria-haspopup="dialog" aria-expanded={open} data-iso={iso}
        onChange={(e) => type(e.target.value)} onClick={show}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); show(); setTimeout(() => (pop.current?.querySelector<HTMLElement>('[aria-pressed="true"]') || pop.current?.querySelector<HTMLElement>('[data-date]:not(:disabled)'))?.focus(), 30); } if (e.key === 'Tab') setOpen(false); }}
        onBlur={() => { if (text.trim() && !parseDmy(text)) setText(dmy(iso)); }}
        className={cn('tabular-nums', className, icon && 'pr-10')} />
      {icon ? (
        <button type="button" tabIndex={-1} disabled={disabled} aria-label={L.open} onClick={() => (open ? setOpen(false) : show())} className="absolute inset-y-0 right-0 grid w-10 place-items-center text-ink-500 hover:text-forest-800 disabled:opacity-40">
          <CalendarDays aria-hidden className="size-4" />
        </button>
      ) : null}
      {name ? <input type="hidden" name={name} value={iso} /> : null}
      {host ? createPortal(
        <div ref={pop} role="dialog" aria-label={L.open} data-testid="date-popover" style={{ top: pos?.top ?? -9999, left: pos?.left ?? 0 }}
          className="fixed z-[120] w-[19rem] max-w-[calc(100vw-1rem)] rounded-2xl bg-white p-3 text-ink-900 shadow-[0_24px_60px_-18px_rgba(18,21,48,.55)] ring-1 ring-black/10">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label={L.prev} disabled={!!min && month <= min.slice(0, 7)} onClick={() => setMonth(shift(month, -1))} className="grid size-9 place-items-center rounded-full hover:bg-sand-100 disabled:opacity-25"><ChevronLeft aria-hidden className="size-5" /></button>
            <p className="font-bold text-forest-950" aria-live="polite">{month ? new Date(`${month}-01T00:00:00Z`).toLocaleDateString(L.loc, { month: 'long', year: 'numeric', timeZone: 'UTC' }) : ''}</p>
            <button type="button" aria-label={L.next} disabled={!!max && month >= max.slice(0, 7)} onClick={() => setMonth(shift(month, 1))} className="grid size-9 place-items-center rounded-full hover:bg-sand-100 disabled:opacity-25"><ChevronRight aria-hidden className="size-5" /></button>
          </div>
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-ink-500">
            {Array.from({ length: 7 }, (_, i) => <span key={i} className="py-1">{new Date(Date.UTC(2026, 0, 3 + i)).toLocaleDateString(L.loc, { weekday: lang === 'bn' ? 'narrow' : 'short', timeZone: 'UTC' }).slice(0, 3)}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
            {Array.from({ length: len }, (_, i) => {
              const d = `${month}-${String(i + 1).padStart(2, '0')}`;
              return (
                <button key={d} type="button" data-date={d} disabled={off(d)} aria-pressed={d === iso} aria-label={dmy(d)} onClick={() => pick(d)} onKeyDown={(e) => gridKey(e, d)}
                  className={cn('grid h-9 place-items-center rounded-lg text-sm font-semibold tabular-nums transition disabled:cursor-default disabled:font-normal disabled:text-ink-300',
                    d === iso ? 'bg-forest-800 text-white' : 'enabled:hover:bg-forest-100', d === today && d !== iso && 'ring-1 ring-inset ring-ember-600/60')}>
                  {lang === 'bn' ? (i + 1).toLocaleString('bn-BD') : i + 1}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-sand-200 pt-2 text-xs font-semibold">
            {(quick || []).filter((x) => x.value).map((x) => <button key={x.label} type="button" onClick={() => pick(x.value)} className="rounded-full bg-forest-800 px-3 py-1.5 text-white hover:bg-forest-900" data-testid="date-quick">{x.label}</button>)}
            {today && !off(today) ? <button type="button" onClick={() => pick(today)} className="rounded-full bg-forest-50 px-3 py-1.5 text-forest-900 hover:bg-forest-100">{L.today}</button> : null}
            {iso && !required ? <button type="button" onClick={() => { set(''); setOpen(false); }} className="ml-auto rounded-full px-3 py-1.5 text-ink-500 hover:bg-sand-100">{L.clear}</button> : null}
          </div>
        </div>, host) : null}
    </span>
  );
}

/** Date + time for ERP forms. Value and change use 'YYYY-MM-DDTHH:MM', like a browser's own date-time box. */
export function DateTimeInput({ id, value, onChange, className, required, ...aria }: { id?: string; value: string; onChange: (v: string) => void; className?: string; required?: boolean; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) {
  const [d, t] = [value.slice(0, 10), value.slice(11, 16)];
  return (
    <span className="grid grid-cols-[1fr_7rem] gap-2">
      <DateInput {...aria} id={id} value={d} required={required} className={className} onChange={(x) => onChange(x ? `${x}T${t || '00:00'}` : '')} />
      <input type="time" aria-label="Time" value={t} disabled={!d} onChange={(e) => onChange(`${d}T${e.target.value || '00:00'}`)} className={className} />
    </span>
  );
}
