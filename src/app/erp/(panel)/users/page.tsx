import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { pendingResets } from '@/lib/server/reset-requests';
import { NewUserForm, ResetRequests, UserRowControls } from '@/components/admin/UserForms';
import { PermissionButton, SectionSummary } from '@/components/admin/Permissions';
import { parseSections } from '@/lib/sections';
import { Card, PageTitle, fmtDate } from '@/components/admin/ui';

export const metadata = { title: 'Staff & permissions' };

export default async function UsersPage() {
  const me = await requireUser(can.manageUsers);
  const users = await query<any>('SELECT id, name, email, phone, job_title, (pin_hash IS NOT NULL) AS has_pin, role, sections, `grants`, is_active, last_login_at, created_at, (locked_until IS NOT NULL AND locked_until > NOW()) AS locked FROM users ORDER BY is_active DESC, role, name');
  const resets = (await pendingResets()).map((r) => ({ ...r, when: fmtDate(r.created_at, true) }));
  return (
    <>
      <PageTitle title="Staff & permissions" sub="Give each person their own PIN, a role, and only the sections they need. Only you can see this page." />
      <ResetRequests rows={resets} />
      <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-ink-100 bg-sand-100/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
            <tr><th className="px-4 py-3">User</th><th className="px-3 py-3">Last sign-in</th><th className="px-3 py-3">Status</th><th className="px-4 py-3 text-right">Manage</th></tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={`border-t border-ink-100 ${u.is_active ? '' : 'opacity-60'}`}>
                <td className="px-4 py-3"><p className="font-semibold">{u.name}{u.id === me.id ? <span className="ml-2 text-xs font-normal text-ink-500">(you)</span> : null}</p><p className="text-xs text-ink-500">{[u.job_title, u.phone, String(u.email).endsWith('@staff.invalid') ? 'PIN-only login' : u.email].filter(Boolean).join(' · ')}</p><p className="text-xs text-ink-500">{u.has_pin ? 'PIN set' : 'No PIN'}</p><SectionSummary role={u.role} sections={parseSections(u.sections)} grants={parseSections(u.grants) || []} /></td>
                <td className="px-3 py-3 text-ink-500">{fmtDate(u.last_login_at, true)}</td>
                <td className="px-3 py-3">{u.locked ? 'Locked' : u.is_active ? 'Active' : 'Inactive'}</td>
                <td className="px-4 py-3"><div className="flex flex-col items-end gap-2">{u.role !== 'super_admin' ? <PermissionButton key={`${u.role}${u.sections}${u.grants}`} u={{ id: u.id, name: u.name, role: u.role, sections: parseSections(u.sections), grants: parseSections(u.grants) || [] }} /> : null}<UserRowControls u={u} self={u.id === me.id} /></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Card title="Add staff member" className="mt-6"><NewUserForm /></Card>
    </>
  );
}
