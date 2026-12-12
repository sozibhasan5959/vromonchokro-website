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

export function LoginForm({ next }: { next?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError('');
    try {
      await post('/api/admin/auth/login', { email: f.get('email'), password: f.get('password') });
      // Only same-site admin paths are allowed as the return target.
      window.location.href = next && /^\/admin(\/|$)/.test(next) ? next : '/admin';
    } catch (err) {
      setError((err as Error).message); setBusy(false);
    }
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Email" id="email" type="email" autoComplete="username" />
      <Field label="Password" id="password" type="password" autoComplete="current-password" />
      {error ? <p role="alert" className="rounded-md bg-ember-50 px-3 py-2 text-sm text-ember-700">{error}</p> : null}
      <button className={`${btn.primary} w-full py-2.5`} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Sign in</button>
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
      await post('/api/admin/auth/setup', { token: f.get('token'), name: f.get('name'), email: f.get('email'), password: f.get('password') });
      window.location.href = '/admin';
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
