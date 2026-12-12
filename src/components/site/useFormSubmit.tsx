'use client';

import { useRef, useState } from 'react';

type State = { status: 'idle' | 'sending' | 'done' | 'error'; error?: string; fields?: Record<string, string>; data?: Record<string, unknown> };

/** Shared JSON form submission with field errors, honeypot and render-time stamp. */
export function useFormSubmit(url: string) {
  const [state, setState] = useState<State>({ status: 'idle' });
  const renderedAt = useRef(Date.now());

  async function submit(form: HTMLFormElement, extra: Record<string, unknown> = {}) {
    setState({ status: 'sending' });
    const body = { ...Object.fromEntries(new FormData(form).entries()), ...extra, t: renderedAt.current };
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setState({ status: 'done', data });
        return data;
      }
      setState({ status: 'error', error: data.error === 'tooMany' || res.status === 429 ? 'tooMany' : data.error || 'serverError', fields: data.fields });
    } catch {
      setState({ status: 'error', error: 'serverError' });
    }
    return null;
  }
  return { state, submit, setState };
}

export const Honeypot = () => (
  <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
    <label>
      Website
      <input type="text" name="website" tabIndex={-1} autoComplete="off" />
    </label>
  </div>
);
