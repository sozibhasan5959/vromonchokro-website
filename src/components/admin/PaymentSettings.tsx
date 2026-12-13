'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { ApiError, useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

type Field = { key: string; label: string; help?: string; options?: string[] };
type Props = {
  code: string; kind: 'manual' | 'online'; enabled: boolean; ready: boolean; hasSecrets: boolean; encryptionReady: boolean;
  config: Record<string, string>; fields: Field[]; secretFields: Field[];
  text: { title_bn: string; title_en: string; instructions_bn: string; instructions_en: string; sort_order: number };
};

export function PaymentMethodForm(p: Props) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [enabled, setEnabled] = useState(p.enabled);
  const [config, setConfig] = useState<Record<string, string>>(p.config);
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [text, setText] = useState(p.text);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function save(extra: Record<string, unknown> = {}) {
    setBusy(true);
    try {
      await api(`/api/erp/payment-methods/${p.code}`, { method: 'PUT', body: { is_enabled: enabled, config, secrets, ...text, ...extra } });
      setSecrets({}); setErrors({}); toast('Saved'); router.refresh();
    } catch (e) { const x = e as ApiError; setErrors(x.details || {}); toast(x.message, 'error'); }
    finally { setBusy(false); }
  }

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label className="flex items-center gap-2.5 text-sm font-semibold"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-4 accent-forest-700" />Show this method to customers</label>
      {p.fields.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {p.fields.map((f) => (
            <label key={f.key} className="text-sm">{f.label}
              {f.options ? (
                <select value={config[f.key] || ''} onChange={(e) => setConfig({ ...config, [f.key]: e.target.value })} className={`${inputCls} mt-1`}>
                  <option value="">Choose…</option>{f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : <input value={config[f.key] || ''} onChange={(e) => setConfig({ ...config, [f.key]: e.target.value })} className={`${inputCls} mt-1`} aria-invalid={!!errors[`config.${f.key}`] || undefined} />}
              {errors[`config.${f.key}`] ? <span className="text-xs text-ember-700">{errors[`config.${f.key}`]}</span> : f.help ? <span className="text-xs text-ink-500">{f.help}</span> : null}
            </label>
          ))}
        </div>
      ) : null}
      {p.secretFields.length ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-4">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-900"><KeyRound className="size-4" />Secret credentials
            {p.hasSecrets ? <span className="inline-flex items-center gap-1 rounded-full bg-forest-100 px-2 py-0.5 text-xs text-forest-800"><CheckCircle2 className="size-3.5" />saved (encrypted)</span> : <span className="rounded-full bg-ember-50 px-2 py-0.5 text-xs text-ember-700">not saved</span>}
          </p>
          {!p.encryptionReady ? <p className="mb-3 rounded-md bg-ember-50 px-3 py-2 text-xs text-ember-700">The server has no PAYMENT_ENCRYPTION_KEY yet, so secrets cannot be saved. Follow step 1 of the guide.</p> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            {p.secretFields.map((f) => (
              <label key={f.key} className="text-sm">{f.label}
                <input type="password" autoComplete="new-password" value={secrets[f.key] || ''} onChange={(e) => setSecrets({ ...secrets, [f.key]: e.target.value })} placeholder={p.hasSecrets ? '•••••• (leave empty to keep)' : ''} disabled={!p.encryptionReady} className={`${inputCls} mt-1`} />
                {f.help ? <span className="text-xs text-ink-500">{f.help}</span> : null}
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-ink-500">Secrets are encrypted before they are stored and are never shown again, not even to admins. To change one, type the new value.</p>
        </div>
      ) : null}
      <details className="rounded-lg border border-ink-100 p-4">
        <summary className="cursor-pointer text-sm font-semibold">Name and instructions shown to customers</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Name (English)<input value={text.title_en} onChange={(e) => setText({ ...text, title_en: e.target.value })} className={`${inputCls} mt-1`} /></label>
          <label className="text-sm">Name (বাংলা)<input value={text.title_bn} onChange={(e) => setText({ ...text, title_bn: e.target.value })} className={`${inputCls} mt-1`} /></label>
          <label className="text-sm">Instructions (English)<textarea rows={3} value={text.instructions_en} onChange={(e) => setText({ ...text, instructions_en: e.target.value })} className={`${inputCls} mt-1`} /></label>
          <label className="text-sm">Instructions (বাংলা)<textarea rows={3} value={text.instructions_bn} onChange={(e) => setText({ ...text, instructions_bn: e.target.value })} className={`${inputCls} mt-1`} /></label>
          <label className="text-sm">Display order<input type="number" value={text.sort_order} onChange={(e) => setText({ ...text, sort_order: Number(e.target.value) })} className={`${inputCls} mt-1`} /></label>
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        <button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Save</button>
        {p.hasSecrets ? <button type="button" className={btn.danger} disabled={busy} onClick={() => { if (confirm('Delete the saved credentials for this gateway? It will be turned off.')) { setEnabled(false); void save({ clear_secrets: true, is_enabled: false }); } }}>Delete credentials</button> : null}
      </div>
    </form>
  );
}
