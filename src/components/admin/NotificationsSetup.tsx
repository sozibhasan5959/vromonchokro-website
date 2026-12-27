'use client';
import { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Download, ExternalLink, Loader2, Search, Send, Share, Smartphone, SquarePlus, Trash2, Volume2 } from 'lucide-react';
import { useAdmin } from './AdminProvider';
import { btn, Card, inputCls } from './ui';
import { currentSub, disablePush, enablePush, isIos, isStandalone, playChimes, pushSupported } from '@/lib/erp-app';
import { cn } from '@/lib/cn';

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** This phone / computer: install the app, turn notifications on, try the sound. */
export function DeviceNotifications({ devices }: { devices: number }) {
  const { api, toast } = useAdmin();
  const [state, setState] = useState<'loading' | 'on' | 'off' | 'denied' | 'unsupported' | 'ios-install'>('loading');
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState(devices);
  const [installEvt, setInstallEvt] = useState<BIP | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());
    const onBip = (e: Event) => { e.preventDefault(); setInstallEvt(e as BIP); };
    window.addEventListener('beforeinstallprompt', onBip);
    window.addEventListener('appinstalled', () => { setInstalled(true); setInstallEvt(null); });
    (async () => {
      if (!pushSupported()) { setState(isIos() && !isStandalone() ? 'ios-install' : 'unsupported'); return; }
      if (Notification.permission === 'denied') { setState('denied'); return; }
      setState(Notification.permission === 'granted' && (await currentSub()) ? 'on' : 'off');
    })();
    return () => window.removeEventListener('beforeinstallprompt', onBip);
  }, []);

  async function turnOn() {
    setBusy(true);
    try {
      const r = await enablePush(api);
      if (r === 'on') {
        setState('on');
        const g = (await api('/api/erp/notify/push')) as { devices: number };
        setCount(g.devices);
        toast('Notifications are on for this device');
      } else setState(r === 'denied' ? 'denied' : 'unsupported');
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  async function turnOff() {
    setBusy(true);
    await disablePush(api);
    setState('off');
    setCount((c) => Math.max(0, c - 1));
    setBusy(false);
    toast('Notifications are off for this device');
  }
  async function test() {
    setBusy(true);
    try { await api('/api/erp/notify/push', { body: { action: 'test' } }); toast('Sent. It should appear in a few seconds.'); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  async function install() {
    if (!installEvt) return;
    await installEvt.prompt();
    const c = await installEvt.userChoice.catch(() => null);
    if (c?.outcome === 'accepted') setInstalled(true);
    setInstallEvt(null);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Notifications on this device">
        <div data-testid="push-state" data-state={state} className="space-y-4">
          <div className="flex items-start gap-3">
            <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', state === 'on' ? 'bg-forest-100 text-forest-800' : 'bg-sand-200 text-ink-700')}><BellRing className="size-5" /></span>
            <div className="text-sm">
              {state === 'loading' && <p className="text-ink-500">Checking…</p>}
              {state === 'on' && <><p className="font-semibold text-forest-900">On: this device gets a notification for every paid booking and for work given to you, even when the ERP is closed.</p><p className="mt-1 text-ink-500">The notification uses this phone&apos;s own notification sound.</p></>}
              {state === 'off' && <><p className="font-semibold text-ink-900">Off on this device.</p><p className="mt-1 text-ink-500">Turn on to get new bookings on this phone or computer even when the ERP is closed. The browser will ask you to allow it.</p></>}
              {state === 'denied' && <><p className="font-semibold text-ember-700">Blocked in this browser.</p><p className="mt-1 text-ink-500">Open the site settings (the lock icon next to the address, or phone Settings › Notifications), allow notifications for this site, then reload.</p></>}
              {state === 'ios-install' && <><p className="font-semibold text-ink-900">iPhone: add the ERP to your Home Screen first.</p><p className="mt-1 text-ink-500">Apple allows notifications only for apps opened from the Home Screen (iOS 16.4 or newer). Follow the steps on the right, open the app from the Home Screen, then come back to this page.</p></>}
              {state === 'unsupported' && <p className="text-ink-500">This browser cannot show notifications. Use Chrome on Android or a computer, or Safari on iPhone (from the Home Screen).</p>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {(state === 'off' || state === 'denied') && <button type="button" className={btn.primary} disabled={busy || state === 'denied'} onClick={turnOn} data-testid="push-on">{busy ? <Loader2 className="size-4 animate-spin" /> : <BellRing className="size-4" />}Turn on notifications</button>}
            {state === 'on' && <button type="button" className={btn.primary} disabled={busy} onClick={test} data-testid="push-test"><Send className="size-4" />Send a test notification</button>}
            {state === 'on' && <button type="button" className={btn.secondary} disabled={busy} onClick={turnOff}>Turn off</button>}
            <button type="button" className={btn.secondary} onClick={async () => { if (!(await playChimes(1))) toast('Tap the page once, then try again', 'error'); }} data-testid="sound-test"><Volume2 className="size-4" />Play the booking sound</button>
          </div>
          <p className="text-xs text-ink-500">{count ? `Your account gets notifications on ${count} device${count > 1 ? 's' : ''}.` : 'No device of yours gets notifications yet.'} While the ERP is open, every new booking also plays a chime and shows a popup; bookings that came while you were away chime one after another when you open it.</p>
        </div>
      </Card>

      <Card title="Install the ERP app">
        <div className="space-y-4 text-sm" data-testid="install-card">
          {installed ? (
            <p className="flex items-center gap-2 font-semibold text-forest-800"><CheckCircle2 className="size-4" />You are using the installed app.</p>
          ) : installEvt ? (
            <button type="button" className={btn.primary} onClick={install} data-testid="install-btn"><Download className="size-4" />Install the app</button>
          ) : null}
          <div>
            <p className="mb-1.5 flex items-center gap-2 font-semibold text-ink-900"><Smartphone className="size-4" />Android (Chrome)</p>
            <ol className="list-decimal space-y-1 pl-5 text-ink-700">
              <li>Open <b>vromonchokro.com/erp</b> in Chrome and sign in.</li>
              <li>Tap <b>⋮</b> (top right) › <b>Install app</b> or <b>Add to Home screen</b>.</li>
              <li>Open <b>ভ্রমণচক্র ERP</b> from the Home screen and turn on notifications here.</li>
            </ol>
          </div>
          <div>
            <p className="mb-1.5 flex items-center gap-2 font-semibold text-ink-900"><Smartphone className="size-4" />iPhone / iPad (Safari)</p>
            <ol className="list-decimal space-y-1 pl-5 text-ink-700">
              <li>Open <b>vromonchokro.com/erp</b> in <b>Safari</b> (not Chrome) and sign in.</li>
              <li>Tap <Share className="inline size-4 align-[-3px]" /> <b>Share</b> › <b>Add to Home Screen</b> <SquarePlus className="inline size-4 align-[-3px]" /> › <b>Add</b>.</li>
              <li>Open the app from the Home Screen, come to <b>Notifications</b> and tap <b>Turn on notifications</b>.</li>
            </ol>
          </div>
          <div>
            <p className="mb-1.5 font-semibold text-ink-900">Computer (Chrome / Edge)</p>
            <p className="text-ink-700">Click the install icon at the right end of the address bar, or ⋮ › <b>Install</b>.</p>
          </div>
          <p className="text-xs text-ink-500">Offline: pages you opened before still open without internet (read only). Saving changes needs internet.</p>
        </div>
      </Card>
    </div>
  );
}

type TgState = {
  telegram_enabled: number; telegram_chat_ids: string | null; telegram_staff_bookings: number; telegram_bot_name: string | null;
  telegram_last_ok_at: string | null; telegram_last_error: string | null; has_token: boolean; bot_id: string | null; encryption: boolean;
};

/** Admins: Telegram bot for booking messages. */
export function TelegramSetup({ initial }: { initial: TgState }) {
  const { api, toast } = useAdmin();
  const [s, setS] = useState(initial);
  const [token, setToken] = useState('');
  const [ids, setIds] = useState(initial.telegram_chat_ids || '');
  const [enabled, setEnabled] = useState(!!initial.telegram_enabled);
  const [staff, setStaff] = useState(!!initial.telegram_staff_bookings);
  const [chats, setChats] = useState<{ id: string; title: string; type: string }[] | null>(null);
  const [busy, setBusy] = useState('');

  async function run<T>(key: string, fn: () => Promise<T>) {
    setBusy(key);
    try { return await fn(); } catch (e) { toast((e as Error).message, 'error'); return undefined; } finally { setBusy(''); }
  }
  const reload = async () => setS((await api('/api/erp/notify/telegram')) as TgState);

  const saveToken = () => run('token', async () => {
    const r = (await api('/api/erp/notify/telegram', { body: { action: 'token', token } })) as { bot: string };
    setToken('');
    await reload();
    toast(`Connected to @${r.bot}`);
  });
  const removeToken = () => run('remove', async () => {
    if (!confirm('Remove the bot token? Telegram messages will stop.')) return;
    await api('/api/erp/notify/telegram', { body: { action: 'removeToken' } });
    setEnabled(false);
    await reload();
  });
  const findChats = () => run('chats', async () => {
    const r = (await api('/api/erp/notify/telegram', { body: { action: 'chats' } })) as { chats: { id: string; title: string; type: string }[] };
    setChats(r.chats);
    // Only one person / group has written to the bot: that is the chat. Put it in the box (replacing a wrong bot id).
    if (r.chats.length === 1) {
      const only = r.chats[0].id;
      setIds((v) => {
        const keep = v.split(/[\s,;]+/).filter((x) => x && x !== s.bot_id && x !== only);
        return [...keep, only].join(', ');
      });
      toast(`Chat found: ${r.chats[0].title}. Now press "Send a test message".`);
    }
  });
  const addChat = (id: string) => setIds((v) => {
    const keep = v.split(/[\s,;]+/).filter((x) => x && x !== s.bot_id);
    return keep.includes(id) ? keep.join(', ') : [...keep, id].join(', ');
  });
  const botIdTyped = !!s.bot_id && ids.split(/[\s,;]+/).includes(s.bot_id);
  const save = () => run('save', async () => {
    const r = (await api('/api/erp/notify/telegram', { body: { action: 'save', enabled, chat_ids: ids, staff_bookings: staff } })) as { chat_ids: string[] };
    setIds(r.chat_ids.join(', '));
    await reload();
    toast(enabled ? 'Saved. New bookings will go to Telegram.' : 'Saved');
  });
  const test = () => run('test', async () => {
    const r = (await api('/api/erp/notify/telegram', { body: { action: 'test', chat_ids: ids } })) as { sent: number; warning: string | null };
    await reload();
    if (r.warning) { toast(`Sent to ${r.sent}, but one chat failed: ${r.warning}`, 'error'); return; }
    setEnabled(true);
    toast('Test message sent. Saved and turned ON: new bookings will come to this chat.');
  });

  const step = (n: number, done: boolean, title: string, body: React.ReactNode) => (
    <li className="relative pl-10">
      <span className={cn('absolute left-0 top-0 grid size-7 place-items-center rounded-full text-xs font-bold', done ? 'bg-forest-700 text-white' : 'bg-sand-200 text-ink-700')}>{done ? <CheckCircle2 className="size-4" /> : n}</span>
      <p className="font-semibold text-ink-900">{title}</p>
      <div className="mt-1.5 space-y-2 text-sm text-ink-700">{body}</div>
    </li>
  );

  return (
    <Card title="Telegram booking messages">
      <div data-testid="telegram-setup" className="space-y-6">
        <p className="text-sm text-ink-500">One Telegram message per booking, sent when the guest has submitted the payment (bookings staff enter are sent at once): guest, phone, dates, rooms, amount and TrxID, with a button to open it in the ERP.</p>
        {(() => {
          const norm = (v: string | null) => (v || '').split(/[\s,;]+/).filter(Boolean).join(',');
          const live = s.has_token && !!s.telegram_enabled && !!norm(s.telegram_chat_ids) && norm(s.telegram_chat_ids) !== s.bot_id;
          const dirty = norm(ids) !== norm(s.telegram_chat_ids) || enabled !== !!s.telegram_enabled;
          return (
            <div data-testid="tg-live" data-live={live ? 'on' : 'off'} role="status" className={cn('rounded-xl px-4 py-3 text-sm', live ? 'bg-forest-50 text-forest-900' : 'bg-amber-50 text-amber-900')}>
              <p className="flex items-center gap-2 font-bold"><span className={cn('size-2.5 rounded-full', live ? 'bg-emerald-500' : 'bg-amber-500')} />{live ? 'ON: bookings go to Telegram' : 'OFF: bookings are not going to Telegram yet'}</p>
              <p className="mt-0.5">{live ? `Chat ${s.telegram_chat_ids}. প্রতিটি নতুন বুকিং এই চ্যাটে যাবে।` : 'নিচের ধাপগুলো শেষ করে "Send a test message" চাপুন। মেসেজ পৌঁছালে নিজে থেকেই চালু ও সেভ হয়ে যাবে।'}</p>
              {dirty && live ? <p className="mt-1 font-semibold text-ember-700">You changed something that is not saved yet. Press Save.</p> : null}
            </div>
          );
        })()}
        {!s.encryption && <p className="rounded-md bg-ember-50 px-3 py-2 text-sm text-ember-700">The server has no encryption key, so the bot token cannot be saved safely. Set PAYMENT_ENCRYPTION_KEY in the hosting panel first.</p>}
        <ol className="space-y-6">
          {step(1, s.has_token, 'Make a bot with @BotFather', (
            <>
              <p>In Telegram, open <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer" className="font-semibold text-forest-800 underline">@BotFather <ExternalLink className="inline size-3" /></a>, send <code className="rounded bg-sand-100 px-1">/newbot</code>, type a name (e.g. ভ্রমণচক্র বুকিং) and a username ending in <code className="rounded bg-sand-100 px-1">bot</code>. BotFather replies with a token like <code className="rounded bg-sand-100 px-1">123456789:AAH…</code>.</p>
              {s.has_token ? (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-md bg-forest-50 px-3 py-1.5 font-semibold text-forest-800" data-testid="tg-bot">Connected: @{s.telegram_bot_name || 'bot'}</span>
                  <span className="text-xs text-ink-500">Token saved encrypted (hidden).</span>
                  <button type="button" className={btn.danger} onClick={removeToken} disabled={!!busy}><Trash2 className="size-4" />Remove</button>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <input type="text" name="vc-telegram-bot-token" autoComplete="off" autoCorrect="off" autoCapitalize="off" data-1p-ignore data-lpignore="true" spellCheck={false} value={token} onChange={(e) => setToken(e.target.value)} placeholder={s.has_token ? 'Paste a new token to replace it' : 'Paste the bot token'} aria-label="Bot token" className={cn(inputCls, 'min-w-0 flex-1 font-mono')} />
                <button type="button" className={btn.primary} onClick={saveToken} disabled={!token.trim() || !!busy || !s.encryption} data-testid="tg-save-token">{busy === 'token' ? <Loader2 className="size-4 animate-spin" /> : null}Check & save</button>
              </div>
            </>
          ))}
          {step(2, !!s.telegram_chat_ids, 'Choose where messages go', (
            <>
              <p>Open your bot in Telegram and press <b>Start</b> (for yourself), or add the bot to your team group and send any message there (for a channel, make the bot an admin and post once). Then press <b>Find chat id</b> and add it.</p>
              <div className="flex flex-wrap gap-2">
                <input value={ids} onChange={(e) => setIds(e.target.value)} placeholder="Chat id, e.g. 123456789 or -1001234567890" aria-label="Chat ids" className={cn(inputCls, 'min-w-0 flex-1 font-mono')} data-testid="tg-chat-ids" />
                <button type="button" className={btn.secondary} onClick={findChats} disabled={!s.has_token || !!busy} data-testid="tg-find"><Search className="size-4" />{busy === 'chats' ? 'Looking…' : 'Find chat id'}</button>
              </div>
              {botIdTyped && (
                <p role="alert" data-testid="tg-botid-warning" className="rounded-md bg-ember-50 px-3 py-2 text-ember-800">
                  <b>{s.bot_id}</b> is the bot&apos;s own id (the number before “:” in the token). A bot cannot message itself, so nothing would arrive.
                  Open <b>@{s.telegram_bot_name || 'your bot'}</b> in Telegram, press <b>Start</b>, then press <b>Find chat id</b>.
                  <span className="mt-1 block">এটা বটের নিজের আইডি। টেলিগ্রামে বটটা খুলে <b>Start</b> চাপুন, তারপর <b>Find chat id</b> চাপুন, আপনার আইডি নিজে থেকে বসে যাবে।</span>
                </p>
              )}
              {chats && (chats.length ? (
                <ul className="divide-y divide-ink-100 rounded-md border border-ink-100" data-testid="tg-chats">
                  {chats.map((c) => (
                    <li key={c.id} className="flex items-center gap-3 px-3 py-2">
                      <div className="min-w-0 flex-1"><p className="truncate font-semibold text-ink-900">{c.title}</p><p className="font-mono text-xs text-ink-500">{c.id} · {c.type}</p></div>
                      <button type="button" className={btn.secondary} onClick={() => addChat(c.id)}>Add</button>
                    </li>
                  ))}
                </ul>
              ) : <p className="rounded-md bg-sand-100 px-3 py-2 text-ink-700">No one has written to the bot yet. Open <b>@{s.telegram_bot_name || 'your bot'}</b> in Telegram and press <b>Start</b> (or send “hi”), then press Find again. কেউ এখনো বটকে মেসেজ দেয়নি: টেলিগ্রামে বটটা খুলে Start চাপুন, তারপর আবার Find চাপুন।</p>)}
              <p className="text-xs text-ink-500">Several chats are fine: separate them with commas.</p>
            </>
          ))}
          {step(3, !!s.telegram_enabled, 'Test and turn on', (
            <>
              <label className="flex items-center gap-2"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-4 accent-forest-700" data-testid="tg-enabled" />Send new bookings to Telegram</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={staff} onChange={(e) => setStaff(e.target.checked)} className="size-4 accent-forest-700" />Also bookings staff enter in the ERP (walk-in, phone)</label>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btn.secondary} onClick={test} disabled={!s.has_token || !ids.trim() || !!busy} data-testid="tg-test"><Send className="size-4" />{busy === 'test' ? 'Sending…' : 'Send a test message'}</button>
                <button type="button" className={btn.primary} onClick={save} disabled={!!busy} data-testid="tg-save">{busy === 'save' ? <Loader2 className="size-4 animate-spin" /> : null}Save</button>
              </div>
            </>
          ))}
        </ol>
        {(s.telegram_last_ok_at || s.telegram_last_error) && (
          <div className="rounded-md border border-ink-100 px-3 py-2 text-xs" data-testid="tg-status">
            {s.telegram_last_ok_at && <p className="text-forest-800">Last message delivered: {s.telegram_last_ok_at}</p>}
            {s.telegram_last_error && <p className="text-ember-700">Last problem: {s.telegram_last_error}</p>}
          </div>
        )}
      </div>
    </Card>
  );
}

type MailState = { on: boolean; host: string; port: string; user: string; from_name: string };

/** Admins: the mailbox the invoice link is sent from. One e-mail per booking, when the invoice is shown to the guest. */
export function MailSetup({ initial }: { initial: MailState }) {
  const { api, toast } = useAdmin();
  const [s, setS] = useState(initial);
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState('');
  const act = async (action: string, body: Record<string, unknown>, msg: string) => {
    setBusy(action);
    try { const r = await api('/api/erp/notify/email', { body: { action, ...body } }); if (r.host) setS(r); setPass(''); toast(r.to ? `${msg} ${r.to}` : msg); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(''); }
  };
  const f = (k: 'host' | 'port' | 'user' | 'from_name', label: string, ph: string) => (
    <label className="text-sm font-medium text-ink-700">{label}<input value={s[k]} onChange={(e) => setS({ ...s, [k]: e.target.value })} placeholder={ph} autoComplete="off" className={cn(inputCls, 'mt-1')} name={`mail-${k}`} /></label>
  );
  return (
    <Card title="E-mail to the customer (optional)">
      <form data-testid="mail-setup" className="space-y-4" onSubmit={(e) => { e.preventDefault(); void act('save', { ...s, pass }, 'Mailbox checked and saved'); }}>
        <p className="text-sm text-ink-700">{s.on ? <b className="text-forest-800">On. </b> : <b>Off. </b>}When you press &ldquo;Show invoice to customer&rdquo;, guests who gave an e-mail address get one message with the link to their invoice. Nothing else is ever e-mailed.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {f('user', 'E-mail address', 'info@vromonchokro.com')}
          <label className="text-sm font-medium text-ink-700">Mailbox password<input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" placeholder={s.on ? 'Saved. Type only to change it' : ''} className={cn(inputCls, 'mt-1')} name="mail-pass" /></label>
          {f('host', 'Mail server (SMTP)', 'smtp.hostinger.com')}
          {f('port', 'Port', '465')}
          {f('from_name', 'Sender name', 'VromonChokro')}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={btn.primary} disabled={!!busy}>{busy === 'save' ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}Check and save</button>
          {s.on ? <button type="button" className={btn.secondary} disabled={!!busy} onClick={() => act('test', {}, 'Test sent to')}><Send className="size-4" />Send a test to this mailbox</button> : null}
          {s.on ? <button type="button" className={btn.secondary} disabled={!!busy} onClick={() => { if (confirm('Turn e-mail off and forget the password?')) void act('remove', {}, 'E-mail is off'); }}><Trash2 className="size-4" />Turn off</button> : null}
        </div>
      </form>
    </Card>
  );
}
