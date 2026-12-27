'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

const id = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join('');
const send = (o: Record<string, unknown>) => {
  const body = JSON.stringify(o);
  if (!navigator.sendBeacon?.('/api/public/seen', body)) void fetch('/api/public/seen', { method: 'POST', body, keepalive: true }).catch(() => {});
};
function visitor(): string {
  try {
    const v = localStorage.getItem('vc-v');
    if (v && /^[a-z0-9]{16}$/.test(v)) return v;
    const n = id(); localStorage.setItem('vc-v', n); return n;
  } catch { return ((window as unknown as { __vcV?: string }).__vcV ||= id()); }
}
let first = true;

/** Tells our own visitor counter that a page was opened, that it is still in front, and that it was left. */
export function SeenBeacon() {
  const path = usePathname();
  useEffect(() => {
    const k = id();
    let opened = false;
    const open = () => {
      if (opened) return; opened = true;
      send({ e: 'open', k, v: visitor(), p: window.location.pathname, r: first ? document.referrer : '', u: first ? new URLSearchParams(window.location.search).get('utm_source') || '' : '' });
      first = false;
    };
    // A page loaded in a background tab counts when the person looks at it.
    const see = () => { if (document.visibilityState === 'visible') { if (opened) send({ e: 'beat', k }); else open(); } else if (opened) send({ e: 'end', k }); };
    if (document.visibilityState === 'visible') open();
    const timer = setInterval(() => { if (opened && document.visibilityState === 'visible') send({ e: 'beat', k }); }, 25_000);
    const leave = () => { if (opened) send({ e: 'end', k }); };
    document.addEventListener('visibilitychange', see);
    window.addEventListener('pagehide', leave);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', see); window.removeEventListener('pagehide', leave); };
  }, [path]);
  return null;
}
