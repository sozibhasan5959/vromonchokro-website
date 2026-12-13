'use client';
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, X } from 'lucide-react';

type Toast = { id: number; kind: 'ok' | 'error'; text: string };
type Me = { id: number; name: string; email: string; role: string; csrf: string };
export type MediaCfg = { cloud: string; preset: string; useCloudinary: boolean; videoMaxMb: number };
type Ctx = {
  me: Me;
  media: MediaCfg;
  toast: (text: string, kind?: Toast['kind']) => void;
  api: <T = any>(path: string, init?: { method?: string; body?: unknown; form?: FormData }) => Promise<T>;
};

const AdminCtx = createContext<Ctx | null>(null);

export class ApiError extends Error {
  constructor(message: string, public status: number, public details?: Record<string, string>) { super(message); }
}

export function AdminProvider({ me, media = { cloud: '', preset: '', useCloudinary: false, videoMaxMb: 100 }, children }: { me: Me; media?: MediaCfg; children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const toast = useCallback((text: string, kind: Toast['kind'] = 'ok') => {
    const id = ++seq.current;
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3500);
  }, []);

  const api = useCallback(async (path: string, init: { method?: string; body?: unknown; form?: FormData } = {}) => {
    const method = init.method || (init.body || init.form ? 'POST' : 'GET');
    const res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: { 'X-CSRF-Token': me.csrf, ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
    });
    if (res.status === 401) { window.location.href = '/erp/login'; throw new ApiError('Signed out', 401); }
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json() : await res.text();
    if (!res.ok) throw new ApiError((data && data.error) || 'Request failed', res.status, data?.details);
    return data;
  }, [me.csrf]);

  const value = useMemo(() => ({ me, media, toast, api }), [me, media, toast, api]);
  return (
    <AdminCtx.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(92vw,380px)] flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'} className={`pointer-events-auto flex items-start gap-3 rounded-lg px-4 py-3 text-sm shadow-lg ${t.kind === 'ok' ? 'bg-forest-900 text-white' : 'bg-ember-700 text-white'}`}>
            {t.kind === 'ok' ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" />}
            <span className="flex-1">{t.text}</span>
            <button type="button" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} aria-label="Dismiss"><X className="size-4" /></button>
          </div>
        ))}
      </div>
    </AdminCtx.Provider>
  );
}

export function useAdmin() {
  const c = useContext(AdminCtx);
  if (!c) throw new Error('useAdmin outside AdminProvider');
  return c;
}
