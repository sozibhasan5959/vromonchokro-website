'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { DateInput } from '@/components/DateInput';
import { useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

type Kind = { key: string; group: string; label: string; hint: string };
/** Tick kinds of test data, see how many there are, and delete them for good. */
export function CleanupForm({ kinds, counts: first, today }: { kinds: Kind[]; counts: Record<string, number>; today: string }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [counts, setCounts] = useState(first);
  const [picked, setPicked] = useState<string[]>([]);
  const [to, setTo] = useState('');
  const [restart, setRestart] = useState(false);
  const [word, setWord] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { let on = true; api<Record<string, number>>(`/api/erp/cleanup?to=${to}`).then((c) => on && setCounts(c)).catch(() => {}); return () => { on = false; }; }, [api, to]);
  const total = picked.reduce((s, k) => s + (counts[k] || 0), 0);
  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));

  async function go(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setBusy('Deleting…');
    let sum = 0;
    try {
      for (let i = 0; i < 200; i++) {
        const r = await api<{ deleted: Record<string, number>; left: number }>('/api/erp/cleanup', { body: { clear: picked, to: to || null, restart, word, password: pw } });
        const n = Object.values(r.deleted).reduce((s, x) => s + x, 0);
        sum += n;
        if (!r.left) break;
        if (!n) throw new Error(`${r.left} could not be deleted. Try again, or delete them one by one.`);
        setBusy(`${sum} deleted, ${r.left} left…`);
      }
      toast(`${sum} deleted`); setPicked([]); setWord(''); setPw(''); setRestart(false);
      setCounts(await api<Record<string, number>>(`/api/erp/cleanup?to=${to}`)); router.refresh();
    } catch (x) { setError((x as Error).message); } finally { setBusy(''); }
  }
  return (
    <form onSubmit={go} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]" data-testid="cleanup-form">
      <div className="space-y-6">
        {[...new Set(kinds.map((k) => k.group))].map((g) => (
          <fieldset key={g} className="overflow-hidden rounded-xl border border-ink-100 bg-white">
            <legend className="float-left w-full px-5 pb-2 pt-4 font-bold text-forest-950">{g}</legend>
            <ul className="clear-both">
              {kinds.filter((k) => k.group === g).map((k) => (
                <li key={k.key} className="border-t border-ink-100"><label className={`flex cursor-pointer items-center gap-4 px-5 py-3 ${counts[k.key] ? 'hover:bg-sand-100/50' : 'opacity-50'}`}>
                  <input type="checkbox" className="size-4 accent-ember-600" checked={picked.includes(k.key)} disabled={!counts[k.key]} onChange={() => toggle(k.key)} data-testid={`clear-${k.key}`} />
                  <span className="min-w-0 flex-1"><span className="block font-semibold text-ink-900">{k.label}</span>{k.hint ? <span className="block text-sm text-ink-500">{k.hint}</span> : null}</span>
                  <b className="tabular-nums text-ink-900" data-testid={`count-${k.key}`}>{(counts[k.key] || 0).toLocaleString('en-IN')}</b>
                </label></li>
              ))}
            </ul>
          </fieldset>
        ))}
      </div>
      <div className="space-y-4 rounded-xl border border-ember-600/40 bg-white p-5 lg:sticky lg:top-6">
        <label className="block text-sm font-medium text-ink-700">Only until this day (optional)<span className="mt-1 block"><DateInput value={to} max={today} onChange={(v) => setTo(v || '')} className={inputCls} /></span><span className="mt-1 block text-xs font-normal text-ink-500">Empty deletes everything of the ticked kinds.</span></label>
        {picked.includes('bookings') && !to ? <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={restart} onChange={(e) => setRestart(e.target.checked)} className="mt-1 size-4 accent-forest-700" data-testid="restart-numbers" />Start invoice numbers from 00001 again</label> : null}
        <label className="block text-sm font-medium text-ink-700">Type DELETE<input value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" className={`${inputCls} mt-1`} data-testid="cleanup-word" /></label>
        <label className="block text-sm font-medium text-ink-700">Your password<input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} className={`${inputCls} mt-1`} data-testid="cleanup-password" /></label>
        {error ? <p role="alert" className="text-sm font-medium text-ember-700">{error}</p> : null}
        <button className={`${btn.danger} w-full`} disabled={!!busy || !total || word !== 'DELETE' || !pw} data-testid="cleanup-go">{busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}{busy || (total ? `Delete ${total.toLocaleString('en-IN')} for good` : 'Tick what to delete')}</button>
      </div>
    </form>
  );
}
