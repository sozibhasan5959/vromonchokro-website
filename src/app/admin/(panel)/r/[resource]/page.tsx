import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Plus } from 'lucide-react';
import { getResource } from '@/lib/admin/resources';
import { listRows } from '@/lib/server/admin-crud';
import { can, requireUser } from '@/lib/server/auth';
import { PageTitle, Pager, btn, inputCls } from '@/components/admin/ui';
import { ResourceTable } from '@/components/admin/ResourceTable';

type Props = { params: Promise<{ resource: string }>; searchParams: Promise<Record<string, string | undefined>> };

export async function generateMetadata({ params }: Props) {
  return { title: getResource((await params).resource)?.label || 'Not found' };
}

export default async function ResourceListPage({ params, searchParams }: Props) {
  const r = getResource((await params).resource);
  if (!r) notFound();
  await requireUser(can[r.perm || 'manageContent']);
  const sp = await searchParams;
  const filters = Object.fromEntries((r.filters || []).map((f) => [f.col, sp[f.col] || '']));
  const data = await listRows(r, { q: sp.q, page: Number(sp.page) || 1, filters });
  const qs = (extra: Record<string, string | number>) => {
    const p = new URLSearchParams(Object.entries({ q: sp.q || '', ...filters, ...extra }).filter(([, v]) => v !== '' && v !== undefined).map(([k, v]) => [k, String(v)]));
    return `/admin/r/${r.key}?${p}`;
  };
  // Reordering only makes sense on the full, unfiltered list.
  const canReorder = !!r.sortable && !sp.q && !Object.values(filters).some(Boolean) && data.pages === 1;

  return (
    <>
      <PageTitle
        title={r.label}
        sub={`${data.total} item${data.total === 1 ? '' : 's'}`}
        actions={r.canCreate === false ? null : <Link href={`/admin/r/${r.key}/new`} className={btn.primary}><Plus className="size-4" />Add {r.singular.toLowerCase()}</Link>}
      />
      {r.search?.length || r.filters?.length ? (
        <form className="mb-4 flex flex-wrap gap-2" role="search">
          {r.search?.length ? <input name="q" defaultValue={sp.q} placeholder="Search…" aria-label="Search" className={`${inputCls} max-w-xs`} /> : null}
          {r.filters?.map((f) => (
            <select key={f.col} name={f.col} defaultValue={filters[f.col]} aria-label={f.label} className={`${inputCls} w-auto`}>
              <option value="">All {f.label.toLowerCase()}</option>
              {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ))}
          <button className={btn.secondary}>Filter</button>
          {sp.q || Object.values(filters).some(Boolean) ? <Link href={`/admin/r/${r.key}`} className={btn.ghost}>Clear</Link> : null}
        </form>
      ) : null}
      <ResourceTable key={data.rows.map((x) => `${x.id}:${x.updated_at ?? ""}:${x.sort_order ?? ""}`).join(",")} resourceKey={r.key} rows={data.rows} canReorder={canReorder} />
      <Pager page={data.page} pages={data.pages} href={(p) => qs({ page: p })} />
    </>
  );
}
