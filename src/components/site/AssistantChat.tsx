'use client';

import Link from 'next/link';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Loader2, RotateCcw, SendHorizontal, Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/cn';

type Msg = { role: 'user' | 'assistant'; content: string };
export type AssistantLabels = { open: string; subtitle: string; placeholder: string; send: string; close: string; disclaimer: string; typing: string; error: string; tooMany: string; restart: string };
type Props = { name: string; greeting: string; suggestions: string[]; locale: 'bn' | 'en'; whatsapp?: string; labels: AssistantLabels; pillClass: string; labelClass: string };

const STORE = 'vc-ai-chat';
const LINK = /(https?:\/\/[^\s)]+|\/(?:bn\/)?(?:booking\/(?:track|[a-f0-9]{32}(?:\/pay)?)|tours|events|visa|resorts|houseboats|destinations|offers|plan-trip|contact|faq|domestic-tours|international-tours|offbeat-tours|book)(?![\w-])(?:\/[\w\-.%]*[\w\-%])*)/g;

/** Plain text with links and **bold**; no HTML from the model is ever rendered. */
function Rich({ text }: { text: string }) {
  const inline = (s: string, k: string) => s.split(LINK).map((part, i) => {
    if (i % 2 === 1) {
      const clean = part.replace(/[.,;:!?]+$/, '');
      const tail = part.slice(clean.length);
      const a = /^https?:/.test(clean)
        ? <a href={clean} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-forest-800 underline">{clean.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)}</a>
        : <Link href={clean} className="font-semibold text-forest-800 underline">{clean}</Link>;
      return <Fragment key={`${k}-${i}`}>{a}{tail}</Fragment>;
    }
    return part.split(/\*\*([^*]+)\*\*/g).map((t, j) => (j % 2 ? <b key={`${k}-${i}-${j}`}>{t}</b> : <Fragment key={`${k}-${i}-${j}`}>{t.replace(/\*\*/g, '')}</Fragment>));
  });
  const lines = text.replace(/\r/g, '').split('\n');
  return (
    <>
      {lines.map((l, i) => {
        const m = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
        if (m) return <p key={i} className="flex gap-1.5 pl-1"><span aria-hidden className="text-ember-600">•</span><span>{inline(m[1], String(i))}</span></p>;
        if (!l.trim()) return <span key={i} className="block h-1.5" />;
        return <p key={i}>{inline(l.replace(/^#+\s*/, ''), String(i))}</p>;
      })}
    </>
  );
}

export function AssistantChat({ name, greeting, suggestions, locale, whatsapp, labels, pillClass, labelClass }: Props) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [chat, setChat] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try { const s = JSON.parse(sessionStorage.getItem(STORE) || 'null'); if (s?.msgs) { setMsgs(s.msgs); setChat(s.chat || ''); } } catch { /* empty */ }
  }, []);
  useEffect(() => { try { sessionStorage.setItem(STORE, JSON.stringify({ chat, msgs: msgs.slice(-30) })); } catch { /* full */ } }, [chat, msgs]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }, [msgs, busy, open]);
  useEffect(() => {
    if (!open) return;
    setTimeout(() => input.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  async function send(q: string) {
    const message = q.trim().slice(0, 600);
    if (!message || busy) return;
    setMsgs((m) => [...m, { role: 'user', content: message }]);
    setText(''); setErr(''); setBusy(true);
    try {
      const res = await fetch('/api/public/assistant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, chat: chat || undefined, locale, page: window.location.pathname }) });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.reply) { setChat(data.chat || chat); setMsgs((m) => [...m, { role: 'assistant', content: String(data.reply) }]); }
      else setErr(res.status === 429 ? labels.tooMany : labels.error);
    } catch { setErr(labels.error); }
    setBusy(false);
  }

  return (
    <>
      <button type="button" onClick={() => setOpen((o) => !o)} className={pillClass} aria-label={labels.open} aria-expanded={open} aria-controls="vc-ai-panel" data-testid="ai-open">
        <span className={labelClass}>{labels.open}</span>
        <span className="relative grid size-10 place-items-center rounded-full bg-gradient-to-br from-forest-700 to-forest-950 text-white">
          <Sparkles aria-hidden className="size-[1.15rem]" />
          <span aria-hidden className="absolute -right-0.5 -top-0.5 size-3 rounded-full bg-ember-600 ring-2 ring-white" />
        </span>
      </button>
      {open ? (
        <section id="vc-ai-panel" role="dialog" aria-label={name} data-testid="ai-panel"
          className="fixed inset-x-2 bottom-2 z-50 flex h-[min(80vh,600px)] flex-col overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_-20px_rgba(18,21,48,.55)] ring-1 ring-black/5 sm:inset-x-auto sm:bottom-5 sm:right-20 sm:w-[380px]">
          <header className="flex items-center gap-3 bg-forest-900 px-4 py-3 text-white">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10"><Sparkles aria-hidden className="size-5" /></span>
            <div className="min-w-0 flex-1"><p className="truncate font-bold leading-tight">{name}</p><p className="text-xs text-white/70">{labels.subtitle}</p></div>
            {msgs.length ? <button type="button" onClick={() => { setMsgs([]); setChat(''); setErr(''); }} className="grid size-8 place-items-center rounded-md hover:bg-white/10" aria-label={labels.restart} title={labels.restart}><RotateCcw aria-hidden className="size-4" /></button> : null}
            <button type="button" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-md hover:bg-white/10" aria-label={labels.close}><X aria-hidden className="size-5" /></button>
          </header>
          <div ref={list} className="flex-1 space-y-3 overflow-y-auto bg-sand-50 px-3 py-4 text-[0.94rem] leading-relaxed" aria-live="polite">
            <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 text-ink-900 ring-1 ring-sand-200"><Rich text={greeting} /></div>
            {!msgs.length && suggestions.length ? (
              <div className="flex flex-wrap gap-1.5 pl-1">
                {suggestions.map((s) => <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-forest-200 bg-white px-3 py-1.5 text-left text-sm font-medium text-forest-900 hover:border-forest-600" data-testid="ai-suggestion">{s}</button>)}
              </div>
            ) : null}
            {msgs.map((m, i) => (
              <div key={i} className={cn('max-w-[88%] rounded-2xl px-3.5 py-2.5', m.role === 'user' ? 'ml-auto rounded-tr-sm bg-forest-800 text-white' : 'rounded-tl-sm bg-white text-ink-900 ring-1 ring-sand-200')} data-testid={m.role === 'assistant' ? 'ai-reply' : 'ai-question'}>
                {m.role === 'user' ? <p className="whitespace-pre-line">{m.content}</p> : <Rich text={m.content} />}
              </div>
            ))}
            {busy ? <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 text-sm text-ink-500 ring-1 ring-sand-200"><Loader2 aria-hidden className="size-4 animate-spin" />{labels.typing}</div> : null}
            {err ? <p role="alert" className="rounded-lg bg-ember-50 px-3 py-2 text-sm text-ember-700">{err}</p> : null}
          </div>
          <form className="border-t border-sand-200 bg-white p-2.5" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
            <div className="flex items-end gap-2">
              <label htmlFor="vc-ai-input" className="sr-only">{labels.placeholder}</label>
              <textarea id="vc-ai-input" ref={input} rows={1} value={text} maxLength={600} placeholder={labels.placeholder}
                onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(text); } }}
                className="max-h-28 min-h-11 flex-1 resize-none rounded-xl border border-sand-300 px-3 py-2.5 text-[0.95rem] outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20" />
              <button type="submit" disabled={busy || !text.trim()} className="grid size-11 shrink-0 place-items-center rounded-xl bg-ember-600 text-white hover:bg-ember-700 disabled:opacity-50" aria-label={labels.send} data-testid="ai-send"><SendHorizontal aria-hidden className="size-5" /></button>
            </div>
            <p className="mt-1.5 px-1 text-[0.7rem] text-ink-500">{labels.disclaimer}{whatsapp ? <> · <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1a8f48]">WhatsApp</a></> : null}</p>
          </form>
        </section>
      ) : null}
    </>
  );
}
