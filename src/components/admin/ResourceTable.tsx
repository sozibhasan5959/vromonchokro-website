'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Pencil, Trash2 } from 'lucide-react';
import { getResource } from '@/lib/admin/resources';
import { useAdmin } from './AdminProvider';
import { Badge, Empty, btn, fmtDate } from './ui';

type Row = Record<string, any>;

export function ResourceTable({ resourceKey, rows: initial, canReorder }: { resourceKey: string; rows: Row[]; canReorder: boolean }) {
  const r = getResource(resourceKey)!;
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
    setBusy(true);
    try {
      await api(`/api/admin/r/${r.key}/reorder`, { body: { ids: next.map((x) => x.id) } });
    } catch (e) {
      toast((e as Error).message, 'error');
      setRows(rows);
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: Row) {
    const name = row.title_bn || row.name_bn || row.label_bn || row.question_bn || row.from_path || row.page_key || `#${row.id}`;
    if (!confirm(`Delete "${name}"? This cannot be undone.`)) return;
    try {
      await api(`/api/admin/r/${r.key}/${row.id}`, { method: 'DELETE' });
      setRows((x) => x.filter((y) => y.id !== row.id));
      toast('Deleted');
      router.refresh();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  if (!rows.length) return <Empty>Nothing here yet.</Empty>;

  return (
    <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="border-b border-ink-100 bg-sand-100/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
          <tr>
            {canReorder ? <th className="w-20 px-3 py-3"><span className="sr-only">Order</span></th> : null}
            {r.list.map((c) => <th key={c.col} className="px-3 py-3">{c.label}</th>)}
            <th className="px-3 py-3 text-right"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const pub = r.publicPath?.(row);
            return (
              <tr key={row.id} className="border-t border-ink-100 align-middle hover:bg-sand-100/40">
                {canReorder ? (
                  <td className="px-3 py-2 whitespace-nowrap">
                    <button type="button" className={btn.ghost} disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="size-4" /></button>
                    <button type="button" className={btn.ghost} disabled={busy || i === rows.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="size-4" /></button>
                  </td>
                ) : null}
                {r.list.map((c, ci) => {
                  const v = row[c.col];
                  let cell: React.ReactNode = v ?? '–';
                  if (c.kind === 'image') cell = v ? <img src={v} alt="" className="h-11 w-16 rounded object-cover" loading="lazy" /> : <div className="h-11 w-16 rounded bg-sand-200" />;
                  else if (c.kind === 'status') cell = <Badge value={String(v)} />;
                  else if (c.kind === 'bool') cell = Number(v) ? 'Yes' : 'No';
                  else if (c.kind === 'date') cell = fmtDate(v, true);
                  else if (c.kind === 'money') cell = v == null ? 'On request' : `${row.currency === 'USD' ? '$' : '৳'}${Number(v).toLocaleString('en-US')}`;
                  else if (typeof v === 'string' && v.length > 90) cell = v.slice(0, 90) + '…';
                  const isTitle = ci === r.list.findIndex((x) => !x.kind);
                  return (
                    <td key={c.col} className="px-3 py-2">
                      {isTitle ? (
                        <>
                          {row.parent_id ? <span className="mr-1 text-ink-300">↳</span> : null}
                          <Link href={`/admin/r/${r.key}/${row.id}`} className="font-semibold text-forest-900 hover:underline">{cell}</Link>
                          {row.title_en && row.title_en !== row.title_bn ? <div className="text-xs text-ink-500">{row.title_en}</div> : null}
                        </>
                      ) : cell}
                    </td>
                  );
                })}
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  {pub && (row.status === 'published' || row.status === undefined) ? <a href={pub} target="_blank" className={btn.ghost} aria-label="View on site"><ExternalLink className="size-4" /></a> : null}
                  <Link href={`/admin/r/${r.key}/${row.id}`} className={btn.ghost} aria-label="Edit"><Pencil className="size-4" /></Link>
                  {r.canDelete === false ? null : <button type="button" onClick={() => remove(row)} className={`${btn.ghost} hover:text-ember-600`} aria-label="Delete"><Trash2 className="size-4" /></button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
