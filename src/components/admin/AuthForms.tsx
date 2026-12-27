'use client';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { inputCls, btn } from './ui';

async function post(path: string, body: unknown) {
  const res = await fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
}

function Field({ label, id, ...rest }: { label: string; id: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink-700">{label}</label>
      <input id={id} name={id} className={inputCls} required {...rest} />
    </div>
  );
}

export function LoginForm({ next, pinFirst = false }: { next?: string; pinFirst?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'pin' | 'email'>(pinFirst ? 'pin' : 'email');
  const [forgot, setForgot] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError('');
    try {
      if (mode === 'pin') await post('/api/erp/auth/pin', { pin: f.get('pin') });
      else await post('/api/erp/auth/login', { email: f.get('email'), password: f.get('password') });
      // Only same-site ERP paths are allowed as the return target.
      window.location.href = next && /^\/erp(\/|$)/.test(next) ? next : '/erp';
    } catch (err) {
      setError((err as Error).message); setBusy(false);
    }
  }
  if (forgot) return <ForgotForm onBack={() => setForgot(false)} />;
  return (
    <form key={mode} onSubmit={onSubmit} className="space-y-4" noValidate>
      {mode === 'pin' ? (
        <Field label="PIN" id="pin" type="password" autoComplete="current-password" autoFocus maxLength={64} className={`${inputCls} text-center text-lg tracking-[0.2em]`} />
      ) : (
        <>
          <Field label="Email" id="email" type="email" autoComplete="username" />
          <Field label="Password" id="password" type="password" autoComplete="current-password" />
        </>
      )}
      {error ? <p role="alert" className="rounded-md bg-ember-50 px-3 py-2 text-sm text-ember-700">{error}</p> : null}
      <button className={`${btn.primary} w-full py-2.5`} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Sign in</button>
      <button type="button" onClick={() => { setMode(mode === 'pin' ? 'email' : 'pin'); setError(''); }} className="w-full text-center text-sm text-ink-500 underline-offset-4 hover:text-forest-800 hover:underline">
        {mode === 'pin' ? 'Use email and password instead' : 'Sign in with PIN'}
      </button>
      <button type="button" onClick={() => setForgot(true)} className="w-full text-center text-sm font-semibold text-forest-800 underline-offset-4 hover:underline" data-testid="forgot-open">Forgot your PIN or password?</button>
    </form>
  );
}

/** Staff who cannot sign in ask the admin for a new PIN or password. The answer never says whether the account exists. */
function ForgotForm({ onBack }: { onBack: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const back = <button type="button" onClick={onBack} className="w-full text-center text-sm text-ink-500 underline-offset-4 hover:text-forest-800 hover:underline">Back to sign in</button>;
  if (sent) return (
    <div className="space-y-4" data-testid="forgot-sent">
      <p role="status" className="rounded-md bg-forest-50 px-4 py-3 text-sm text-forest-900">If we found your account, the admin now has your request. They will set a new PIN or password and give it to you in person.</p>
      {back}
    </div>
  );
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      setBusy(true); setError('');
      try { await post('/api/erp/auth/forgot', { who: f.get('who'), note: f.get('note') }); setSent(true); }
      catch (err) { setError((err as Error).message === 'tooMany' ? 'Too many requests. Try again in 15 minutes, or call the office.' : (err as Error).message); }
      finally { setBusy(false); }
    }}>
      <p className="text-sm text-ink-700">Only the admin can set a new one. Tell us who you are and they get your request.</p>
      <Field label="Your phone number, e-mail or full name" id="who" autoComplete="username" autoFocus minLength={3} maxLength={190} />
      <div>
        <label htmlFor="note" className="mb-1.5 block text-sm font-medium text-ink-700">Message (optional)</label>
        <input id="note" name="note" maxLength={250} className={inputCls} />
      </div>
      {error ? <p role="alert" className="rounded-md bg-ember-50 px-3 py-2 text-sm text-ember-700">{error}</p> : null}
      <button className={`${btn.primary} w-full py-2.5`} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Send request to the admin</button>
      {back}
    </form>
  );
}

export function SetupForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get('password') !== f.get('confirm')) { setError('Passwords do not match.'); return; }
    setBusy(true); setError('');
    try {
      await post('/api/erp/auth/setup', { token: f.get('token'), name: f.get('name'), email: f.get('email'), password: f.get('password') });
      window.location.href = '/erp';
    } catch (err) {
      setError((err as Error).message); setBusy(false);
    }
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Setup token (from the server's ADMIN_SETUP_TOKEN)" id="token" type="password" autoComplete="off" />
      <Field label="Your name" id="name" autoComplete="name" />
      <Field label="Email" id="email" type="email" autoComplete="username" />
      <Field label="Password (12+ characters, letters and numbers)" id="password" type="password" minLength={12} autoComplete="new-password" />
      <Field label="Confirm password" id="confirm" type="password" minLength={12} autoComplete="new-password" />
      {error ? <p role="alert" className="rounded-md bg-ember-50 px-3 py-2 text-sm text-ember-700">{error}</p> : null}
      <button className={`${btn.primary} w-full py-2.5`} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Create owner account</button>
    </form>
  );
}
