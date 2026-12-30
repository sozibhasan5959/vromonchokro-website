'use client';

import { useEffect, useRef, useState } from 'react';
import { Headset, Phone, Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AssistantChat, type AssistantLabels } from './AssistantChat';

type Assistant = { name: string; greeting: string; suggestions: string[]; locale: 'bn' | 'en'; labels: AssistantLabels };
type Labels = { support: string; close: string; call: string; messenger: string; whatsapp: string };

const WA = 'M16 3C8.8 3 3 8.7 3 15.8c0 2.5.7 4.9 2 7L3 29l6.4-2c2 1.1 4.3 1.7 6.6 1.7 7.2 0 13-5.7 13-12.8S23.2 3 16 3zm0 23.4c-2.1 0-4.1-.6-5.9-1.6l-.4-.3-3.8 1.2 1.2-3.7-.3-.4a10.3 10.3 0 0 1-1.7-5.8C5.1 10 10 5.2 16 5.2S26.9 10 26.9 15.8 22 26.4 16 26.4zm6-7.8c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.7l.5-.6.3-.5c.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.8s1.2 3.2 1.4 3.4c.2.2 2.4 3.6 5.7 5 .8.3 1.4.5 1.9.7.8.2 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z';
const FB = 'M12 2C6.4 2 2 6.1 2 11.6c0 2.9 1.2 5.4 3.2 7.1v3.3l3-1.7c.9.3 1.8.4 2.8.4 5.6 0 10-4.1 10-9.6S17.6 2 12 2zm1 12.9-2.6-2.7-5 2.7 5.5-5.8 2.6 2.7 4.9-2.7-5.4 5.8z';

/** One "Support" button; a click opens the ways to reach the office: AI assistant, call, Messenger and WhatsApp. */
export function ContactStack({ phone, whatsapp, facebook, labels, assistant }: { phone: string; whatsapp: string; facebook?: string; labels: Labels; assistant?: Assistant | null }) {
  const [open, setOpen] = useState(false);
  const [chat, setChat] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const fbSlug = facebook?.match(/facebook\.com\/(?!profile\.php)([A-Za-z0-9.\-]+)\/?$/)?.[1];

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', key); };
  }, [open]);

  const row = 'flex w-full items-center gap-3 rounded-full bg-white p-1.5 pl-4 text-sm font-semibold text-forest-950 shadow-[0_10px_30px_-10px_rgb(7_31_23/0.5)] ring-1 ring-black/5 transition-transform hover:-translate-x-0.5';
  const icon = 'ml-auto grid size-10 shrink-0 place-items-center rounded-full text-white';
  const items = [
    assistant ? (
      <button key="ai" type="button" data-testid="ai-open" className={row} onClick={() => { setOpen(false); setChat(true); }}>
        {assistant.labels.open}<span className={cn(icon, 'bg-gradient-to-br from-forest-700 to-forest-950')}><Sparkles aria-hidden className="size-[1.15rem]" /></span>
      </button>
    ) : null,
    phone ? (
      <a key="call" href={`tel:+88${phone}`} className={row}>
        <span>{labels.call}<span className="block text-xs font-medium text-ink-500">{phone}</span></span><span className={cn(icon, 'bg-forest-800')}><Phone aria-hidden className="size-[1.1rem]" /></span>
      </a>
    ) : null,
    fbSlug ? (
      <a key="fb" href={`https://m.me/${fbSlug}`} target="_blank" rel="noopener noreferrer" className={row}>
        {labels.messenger}<span className={cn(icon, 'bg-gradient-to-br from-[#0a7cff] to-[#a033ff]')}><svg aria-hidden viewBox="0 0 24 24" className="size-5 fill-current"><path d={FB} /></svg></span>
      </a>
    ) : null,
    whatsapp ? (
      <a key="wa" href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className={row}>
        {labels.whatsapp}<span className={cn(icon, 'bg-[#1fa855]')}><svg aria-hidden viewBox="0 0 32 32" className="size-6 fill-current"><path d={WA} /></svg></span>
      </a>
    ) : null,
  ].filter(Boolean);
  if (!items.length) return null;

  return (
    <>
      <div ref={root} data-testid="support" className={cn('fixed bottom-5 right-4 z-40 flex flex-col items-end gap-2.5 max-lg:bottom-20 print:hidden', chat && 'hidden')}>
        <div id="support-menu" hidden={!open} className="w-60">
          <ul className="flex flex-col gap-2">{items.map((x, i) => <li key={i} className="support-item" style={{ animationDelay: `${(items.length - 1 - i) * 35}ms` }}>{x}</li>)}</ul>
        </div>
        <button ref={btn} type="button" data-testid="support-open" aria-expanded={open} aria-controls="support-menu" onClick={() => setOpen(!open)}
          className="flex h-13 items-center gap-2 rounded-full bg-[#1a8f48] pl-4 pr-5 font-bold text-white shadow-[0_12px_30px_-10px_rgba(18,21,48,.6)] ring-4 ring-white/80 transition-colors hover:bg-[#157a3c]">
          {open ? <X aria-hidden className="size-5" /> : <Headset aria-hidden className="size-5" />}{open ? labels.close : labels.support}
        </button>
      </div>
      {assistant ? <AssistantChat {...assistant} whatsapp={whatsapp} open={chat} onClose={() => { setChat(false); setTimeout(() => btn.current?.focus(), 0); }} /> : null}
    </>
  );
}
