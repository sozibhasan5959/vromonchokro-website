'use client';
import { useMemo, useState } from 'react';
import { Loader2, RotateCcw } from 'lucide-react';
import { useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

type Row = { key: string; bn: string; en: string };

export function SiteTextForm({ rows, overrides }: { rows: Row[]; overrides: { bn: Record<string, string>; en: Record<string, string> } }) {
  const { api, toast } = useAdmin();
  const [o, setO] = useState(overrides);
  const [q, setQ] = useState('');
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => (!onlyChanged || o.bn[r.key] || o.en[r.key]) && (!s || r.key.toLowerCase().includes(s) || r.bn.toLowerCase().includes(s) || r.en.toLowerCase().includes(s) || (o.bn[r.key] || '').toLowerCase().includes(s) || (o.en[r.key] || '').toLowerCase().includes(s)));
  }, [rows, q, onlyChanged, o]);
  const set = (lang: 'bn' | 'en', key: string, v: string) => setO((x) => ({ ...x, [lang]: { ...x[lang], [key]: v } }));
  const changed = Object.values(o.bn).filter(Boolean).length + Object.values(o.en).filter(Boolean).length;
  return (
    <div>
      <div className="sticky top-0 z-10 mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-ink-100 bg-white p-3 lg:top-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search text, e.g. Book now or বুক করুন" aria-label="Search text" className={`${inputCls} max-w-sm`} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} className="accent-forest-700" />Only changed ({changed})</label>
        <button type="button" className={`${btn.primary} ml-auto`} disabled={busy} onClick={async () => {
          setBusy(true);
          try { await api('/api/erp/site-text', { method: 'PUT', body: o }); toast('Website text saved. It shows on the site within a few seconds.'); }
          catch (e) { toast((e as Error).message, 'error'); }
          finally { setBusy(false); }
        }}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Save all</button>
      </div>
      <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-ink-100 bg-sand-100/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-500"><tr><th className="w-40 px-3 py-2">Key</th><th className="px-3 py-2">English</th><th className="px-3 py-2">বাংলা</th><th className="w-10" /></tr></thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.key} className="border-t border-ink-100 align-top">
                <td className="px-3 py-2 font-mono text-xs text-ink-500">{r.key}</td>
                {(['en', 'bn'] as const).map((lang) => (
                  <td key={lang} className="px-3 py-2">
                    <input value={o[lang][r.key] ?? ''} placeholder={r[lang]} onChange={(e) => set(lang, r.key, e.target.value)} aria-label={`${r.key} ${lang}`} className={`${inputCls} py-1.5 text-sm ${o[lang][r.key] ? 'border-forest-600 bg-forest-50/40' : ''}`} />
                  </td>
                ))}
                <td className="py-2">{o.bn[r.key] || o.en[r.key] ? <button type="button" className={btn.ghost} aria-label="Reset to default" title="Reset to default" onClick={() => { set('bn', r.key, ''); set('en', r.key, ''); }}><RotateCcw className="size-4" /></button> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
