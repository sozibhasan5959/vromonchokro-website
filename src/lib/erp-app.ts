'use client';
/**
 * Browser side of the ERP app: the booking chime (made with Web Audio, no sound file), the service worker
 * that makes the ERP installable / usable offline, and phone / desktop push notifications.
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    // A short, soft echo so the chime rings like glass instead of beeping.
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.16;
    const fb = ctx.createGain();
    fb.gain.value = 0.28;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    master.connect(ctx.destination);
    master.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(ctx.destination);
  }
  return ctx;
}

/** Try to start audio. Browsers allow it only after the person has tapped / clicked on the page at least once. */
export async function unlockAudio(): Promise<boolean> {
  const c = audio();
  if (!c) return false;
  if (c.state === 'running') return true;
  await Promise.race([c.resume().catch(() => {}), new Promise((r) => setTimeout(r, 350))]);
  return (c.state as string) === 'running';
}
export const audioReady = () => ctx?.state === 'running';

/** One bell note: a pure tone plus quiet inharmonic overtones, fast attack, long glassy decay. */
function bell(c: AudioContext, out: AudioNode, freq: number, t: number, level: number) {
  const partials: [number, number, number][] = [[1, 1, 1.5], [2.01, 0.22, 0.7], [2.76, 0.12, 0.45], [5.4, 0.04, 0.2]];
  for (const [mult, amp, decay] of partials) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * mult, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level * amp, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + decay + 0.05);
  }
}

/** "Ting-ting-ting": three rising notes, about 0.9 s. */
function chimeAt(c: AudioContext, t: number) {
  const out = master!;
  bell(c, out, 1318.5, t, 0.5); // E6
  bell(c, out, 1661.2, t + 0.13, 0.45); // G#6
  bell(c, out, 1975.5, t + 0.26, 0.42); // B6
}

/** Play the chime `times` times one after another (one per booking, at most 5). Returns false if audio is blocked. */
export async function playChimes(times: number): Promise<boolean> {
  if (!(await unlockAudio())) return false;
  const c = ctx!;
  const n = Math.max(1, Math.min(5, times));
  const start = c.currentTime + 0.05;
  for (let i = 0; i < n; i++) chimeAt(c, start + i * 1.15);
  try { navigator.vibrate?.(Array.from({ length: n }, () => [90, 60, 90, 600]).flat()); } catch { /* not supported */ }
  return true;
}

/* ---------------- Service worker + push ---------------- */

export const swSupported = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
export const pushSupported = () => swSupported() && typeof window !== 'undefined' && 'PushManager' in window && 'Notification' in window;
export const isStandalone = () => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
export const isIos = () => typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

export async function registerSW(): Promise<ServiceWorkerRegistration | null> {
  if (!swSupported()) return null;
  try { return await navigator.serviceWorker.register('/erp/sw', { scope: '/erp', updateViaCache: 'none' }); } catch { return null; }
}
async function reg() {
  if (!swSupported()) return null;
  return (await navigator.serviceWorker.getRegistration('/erp')) || (await registerSW());
}

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export async function currentSub(): Promise<PushSubscription | null> {
  const r = await reg();
  return (await r?.pushManager.getSubscription()) || null;
}

type Api = (path: string, init?: { method?: string; body?: unknown }) => Promise<unknown>;
const OFF_KEY = 'vc-push-off';

/** Ask permission (needs a tap) and subscribe this device. */
export async function enablePush(api: Api): Promise<'on' | 'denied' | 'unsupported'> {
  if (!pushSupported()) return 'unsupported';
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') return 'denied';
  await subscribe(api);
  localStorage.removeItem(OFF_KEY);
  return 'on';
}

async function subscribe(api: Api) {
  const r = await reg();
  if (!r) throw new Error('This browser cannot run the app in the background.');
  await navigator.serviceWorker.ready;
  const { publicKey } = (await api('/api/erp/notify/push')) as { publicKey: string };
  let sub = await r.pushManager.getSubscription();
  // A subscription made with another server key cannot be used: replace it.
  const key = sub?.options?.applicationServerKey;
  if (sub && key && btoa(String.fromCharCode(...new Uint8Array(key))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== publicKey) {
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
  await api('/api/erp/notify/push', { body: { subscription: sub.toJSON() } });
}

/** Already allowed and not turned off on purpose: keep this device subscribed (after a sign-in, a new key...). */
export async function keepPushAlive(api: Api) {
  if (!pushSupported() || Notification.permission !== 'granted' || localStorage.getItem(OFF_KEY)) return;
  await subscribe(api).catch(() => {});
}

export async function disablePush(api: Api) {
  localStorage.setItem(OFF_KEY, '1');
  const sub = await currentSub();
  if (sub) {
    await api('/api/erp/notify/push', { body: { action: 'unsubscribe', endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
}

/** Sign-out on this device: stop its notifications and forget the pages saved for offline use. */
export async function appSignOut(api: Api) {
  try {
    const sub = await currentSub();
    if (sub) {
      await api('/api/erp/notify/push', { body: { action: 'unsubscribe', endpoint: sub.endpoint } }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    (await reg())?.active?.postMessage({ type: 'clear' });
    if (typeof caches !== 'undefined') await caches.delete('vc-erp-pages');
    (navigator as unknown as { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => {});
  } catch { /* never block signing out */ }
}

export function setBadge(n: number) {
  const nav = navigator as unknown as { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try { (n > 0 ? nav.setAppBadge?.(n) : nav.clearAppBadge?.())?.catch(() => {}); } catch { /* not supported */ }
}
