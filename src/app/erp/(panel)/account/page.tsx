import { can, requireUser } from '@/lib/server/auth';
import { queryOne } from '@/lib/db';
import { envOwnerPin } from '@/lib/server/owner-pin';
import { AskResetForm, PasswordForm, PinForm } from '@/components/admin/UserForms';
import { Card, PageTitle } from '@/components/admin/ui';

export const metadata = { title: 'My account' };

export default async function AccountPage() {
  const me = await requireUser();
  const owner = can.manageUsers(me);
  const row = await queryOne<{ has: number }>('SELECT pin_hash IS NOT NULL AS has FROM users WHERE id = ?', [me.id]);
  const waiting = owner ? 0 : Number((await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM reset_requests WHERE user_id = ? AND status = 'pending'", [me.id]).catch(() => null))?.n || 0);
  return (
    <>
      <PageTitle title="My account" sub={`${me.name} · ${me.email.endsWith('@staff.invalid') ? '' : `${me.email} · `}${me.role.replace('_', ' ')}`} actions={<a href={`/erp/team/${me.id}`} className="text-sm font-semibold text-forest-800 underline">My profile, photo & status</a>} />
      {owner ? (
        <div className="space-y-6">
          <Card title="ERP sign-in PIN"><PinForm hasPin={!!row?.has} />{envOwnerPin() ? <p className="mt-4 max-w-md rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-ink-700 ring-1 ring-amber-200">The hosting also has an owner PIN (ERP_OWNER_PIN). It keeps working after you change the PIN here. Remove it in Hostinger if someone else may know it.</p> : null}</Card>
          <Card title="Change password"><PasswordForm /></Card>
        </div>
      ) : (
        <div className="space-y-6">
          <Card title="PIN and password"><AskResetForm waiting={!!waiting} /></Card>
          <Card title="Your account"><p className="text-sm text-ink-700">Keep your phone number and photo up to date in your profile, so the team can reach you.</p></Card>
        </div>
      )}
    </>
  );
}
