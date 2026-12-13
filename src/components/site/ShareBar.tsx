'use client';
import { useEffect, useState } from 'react';
import { Check, Link2, MessageCircle, Share2 } from 'lucide-react';
import { FacebookIcon } from './brand-icons';
import { cn } from '@/lib/cn';

type Labels = { share: string; shareOn: string; copyLink: string; linkCopied: string };

/** Share buttons: the phone's own share sheet where available, plus Facebook, WhatsApp and copy link. */
export function ShareBar({ url, title, labels, tone = 'dark', className }: { url: string; title: string; labels: Labels; tone?: 'dark' | 'light'; className?: string }) {
  const [copied, setCopied] = useState(false);
  const [native, setNative] = useState(false);
  const [href, setHref] = useState(url);
  useEffect(() => {
    setNative(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
    // Share the address the visitor is actually on (temporary domain, /bn, ...), keeping the anchor.
    try { const u = new URL(url, window.location.href); setHref(`${window.location.origin}${u.pathname}${u.search}${u.hash}`); } catch { /* keep */ }
  }, [url]);
  const enc = encodeURIComponent(href);
  const btn = cn('inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition', tone === 'dark' ? 'bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/20' : 'bg-white text-forest-900 ring-1 ring-sand-300 hover:bg-sand-100');
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)} data-testid="share-bar">
      {native ? (
        <button type="button" className={cn(btn, 'bg-ember-600 text-white ring-0 hover:bg-ember-700')} onClick={() => navigator.share({ title, url: href }).catch(() => {})}>
          <Share2 aria-hidden className="size-4" />{labels.share}
        </button>
      ) : null}
      <a className={btn} href={`https://www.facebook.com/sharer/sharer.php?u=${enc}`} target="_blank" rel="noopener noreferrer" aria-label={labels.shareOn.replace('{name}', 'Facebook')}>
        <FacebookIcon className="size-4" />Facebook
      </a>
      <a className={btn} href={`https://wa.me/?text=${encodeURIComponent(`${title} ${href}`)}`} target="_blank" rel="noopener noreferrer" aria-label={labels.shareOn.replace('{name}', 'WhatsApp')}>
        <MessageCircle aria-hidden className="size-4" />WhatsApp
      </a>
      <button type="button" className={btn} onClick={async () => { await navigator.clipboard?.writeText(href).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>
        {copied ? <Check aria-hidden className="size-4" /> : <Link2 aria-hidden className="size-4" />}{copied ? labels.linkCopied : labels.copyLink}
      </button>
    </div>
  );
}
