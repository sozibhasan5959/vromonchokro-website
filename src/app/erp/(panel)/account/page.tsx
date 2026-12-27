import { can, requireUser } from '@/lib/server/auth';
import { queryOne } from '@/lib/db';
import { PasswordForm, PinForm } from '@/components/admin/UserForms';
import { Card, PageTitle } from '@/components/admin/ui';

export const metadata = { title: 'My account' };

export default async function AccountPage() {
  const me = await requireUser();
  const owner = can.manageUsers(me);
  const row = await queryOne<{ has: number }>('SELECT pin_hash IS NOT NULL AS has FROM users WHERE id = ?', [me.id]);
  return (
    <>
      <PageTitle title="My account" sub={`${me.name} · ${me.email.endsWith('@staff.invalid') ? '' : `${me.email} · `}${me.role.replace('_', ' ')}`} actions={<a href={`/erp/team/${me.id}`} className="text-sm font-semibold text-forest-800 underline">My profile, photo & status</a>} />
      {owner ? (
        <div className="space-y-6">
          <Card title="ERP sign-in PIN"><PinForm hasPin={!!row?.has} /></Card>
          <Card title="Change password"><PasswordForm /></Card>
        </div>
      ) : <Card title="Your account"><p className="text-sm text-ink-700">Keep your phone number and photo up to date in your profile, so the team can reach you.</p></Card>}
    </>
  );
}
