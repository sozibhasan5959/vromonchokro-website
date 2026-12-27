'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { getSettingGroup } from '@/lib/admin/settings';
import { cn } from '@/lib/cn';
import { ApiError, useAdmin } from './AdminProvider';
import { MediaPicker } from './MediaPicker';
import { btn, inputCls } from './ui';

export function SettingsForm({ group, value }: { group: string; value: any }) {
  const g = getSettingGroup(group)!;
  const fields = g.fields?.filter((f) => !f.page);
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [data, setData] = useState<Record<string, any>>(() => (g.list ? {} : { ...(value || {}) }));
  const [items, setItems] = useState<Record<string, string>[]>(() => (Array.isArray(value) ? value : []));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/api/erp/settings/${g.key}`, { method: 'PUT', body: g.list ? { items } : Object.fromEntries(fields!.filter((f) => f.key in data).map((f) => [f.key, data[f.key]])) });
      setErrors({}); toast('Settings saved'); router.refresh();
    } catch (err) {
      const x = err as ApiError; setErrors(x.details || {}); toast(x.message, 'error');
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={save} className="rounded-xl border border-ink-100 bg-white p-5" noValidate>
      <h2 className="text-lg font-bold text-forest-950">{g.label}</h2>
      <p className="mb-5 mt-1 text-sm text-ink-500">{g.description}</p>
      {g.key === 'appearance' ? <Link href="/erp/welcome" className={cn(btn.secondary, 'mb-5')}>Open logo animation &amp; popup</Link> : null}
      {fields ? (
        <div className="grid gap-5 md:grid-cols-2">
          {fields.map((f) => {
            const id = `s-${g.key}-${f.key}`;
            const err = errors[f.key];
            if (f.type === 'checkbox') return (
              <label key={f.key} className="flex items-center gap-2.5 text-sm font-medium md:col-span-2"><input id={id} type="checkbox" checked={!!data[f.key]} onChange={(e) => setData({ ...data, [f.key]: e.target.checked })} className="size-4 accent-forest-700" />{f.label}</label>
            );
            return (
              <div key={f.key} className={cn(!f.half && 'md:col-span-2')}>
                <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink-700">{f.label}</label>
                {f.type === 'select' ? (
                  <select id={id} value={data[f.key] ?? ''} onChange={(e) => setData({ ...data, [f.key]: e.target.value })} className={inputCls}>
                    <option value="">Default</option>
                    {f.options?.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
                  </select>
                ) : f.type === 'textarea' ? (
                  <textarea id={id} rows={3} value={data[f.key] ?? ''} onChange={(e) => setData({ ...data, [f.key]: e.target.value })} className={inputCls} aria-invalid={!!err || undefined} />
                ) : f.type === 'image' ? (
                  <div className="flex items-center gap-3">
                    {data[f.key] ? <img src={data[f.key]} alt="" className="h-16 w-28 rounded object-cover" /> : null}
                    <button type="button" className={btn.secondary} onClick={() => setPicker(f.key)}>{data[f.key] ? 'Change' : 'Choose image'}</button>
                    {data[f.key] ? <button type="button" className={btn.ghost} onClick={() => setData({ ...data, [f.key]: '' })}>Remove</button> : null}
                  </div>
                ) : (
                  <input id={id} type={f.type === 'email' ? 'email' : f.type === 'phone' ? 'tel' : 'text'} value={data[f.key] ?? ''} onChange={(e) => setData({ ...data, [f.key]: e.target.value })} className={inputCls} aria-invalid={!!err || undefined} />
                )}
                {err ? <p className="mt-1 text-xs font-medium text-ember-700">{err}</p> : f.help ? <p className="mt-1 text-xs text-ink-500">{f.help}</p> : null}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((it, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[120px_1fr_1fr_auto]">
              {g.list!.map((c) => <input key={c.key} aria-label={c.label} placeholder={c.label} value={it[c.key] || ''} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, [c.key]: e.target.value } : x)))} className={inputCls} />)}
              <button type="button" className={btn.ghost} onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="size-4" /></button>
            </div>
          ))}
          <button type="button" className={btn.secondary} onClick={() => setItems([...items, {}])}><Plus className="size-4" />Add</button>
        </div>
      )}
      <div className="mt-6 flex justify-end"><button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Save {g.label.toLowerCase()}</button></div>
      <MediaPicker open={!!picker} onClose={() => setPicker(null)} onPick={([p]) => picker && setData({ ...data, [picker]: p })} />
    </form>
  );
}
