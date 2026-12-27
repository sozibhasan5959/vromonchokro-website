import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { Empty, PageTitle, Pager, btn, fmtDate, inputCls } from '@/components/admin/ui';

export const metadata = { title: 'Activity log' };

export default async function LogsPage({ searchParams }: { searchParams: Promise<{ page?: string; user?: string; entity?: string }> }) {
  const me = await requireUser(can.viewLogs);
  const sp = await searchParams;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const where: string[] = []; const params: (string | number)[] = [];
  if (/^\d+$/.test(sp.user || '')) { where.push('l.user_id = ?'); params.push(Number(sp.user)); }
  if (sp.entity) { where.push('l.entity = ?'); params.push(sp.entity.slice(0, 50)); }
  // Who may do what, PINs and passwords stay between the super admin and the person.
  const hide = me.role === 'super_admin' ? '' : " AND NOT (l.entity <=> 'user' AND l.action NOT IN ('login','login_pin','status'))";
  if (hide) where.push(`1 = 1${hide}`);
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const [[{ n }], rows, users, entities] = await Promise.all([
    query<{ n: number }>(`SELECT COUNT(*) AS n FROM activity_logs l ${w}`, params),
    query<any>(`SELECT l.*, u.name FROM activity_logs l LEFT JOIN users u ON u.id = l.user_id ${w} ORDER BY l.id DESC LIMIT 50 OFFSET ${(page - 1) * 50}`, params),
    query<{ id: number; name: string }>('SELECT id, name FROM users ORDER BY name'),
    query<{ entity: string }>('SELECT DISTINCT entity FROM activity_logs WHERE entity IS NOT NULL ORDER BY entity'),
  ]);
  return (
    <>
      <PageTitle title="Activity log" sub="Who changed what, and when. Kept for auditing." />
      <form className="mb-4 flex flex-wrap gap-2">
        <select name="user" defaultValue={sp.user || ''} aria-label="User" className={`${inputCls} w-auto!`}><option value="">All users</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        <select name="entity" defaultValue={sp.entity || ''} aria-label="Area" className={`${inputCls} w-auto!`}><option value="">All areas</option>{entities.map((e) => <option key={e.entity} value={e.entity}>{e.entity}</option>)}</select>
        <button className={btn.secondary}>Filter</button>
      </form>
      {rows.length ? (
        <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-ink-100 bg-sand-100/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-500"><tr><th className="px-4 py-3">When</th><th className="px-3 py-3">User</th><th className="px-3 py-3">Action</th><th className="px-3 py-3">Details</th><th className="px-4 py-3">IP</th></tr></thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id} className="border-t border-ink-100 align-top">
                  <td className="whitespace-nowrap px-4 py-2.5 text-ink-500">{fmtDate(l.created_at, true)}</td>
                  <td className="px-3 py-2.5">{l.name || 'System'}</td>
                  <td className="px-3 py-2.5"><span className="font-semibold">{l.action}</span> {l.entity}{l.entity_id ? ` #${l.entity_id}` : ''}</td>
                  <td className="max-w-[320px] truncate px-3 py-2.5 font-mono text-xs text-ink-500" title={l.details || ''}>{l.details || ''}</td>
                  <td className="px-4 py-2.5 text-xs text-ink-500">{l.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>No activity yet.</Empty>}
      <Pager page={page} pages={Math.max(1, Math.ceil(Number(n) / 50))} href={(p) => `/erp/logs?page=${p}&user=${sp.user || ''}&entity=${sp.entity || ''}`} />
    </>
  );
}
