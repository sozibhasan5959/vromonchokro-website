import { requireUser } from '@/lib/server/auth';
import { PasswordForm } from '@/components/admin/UserForms';
import { Card, PageTitle } from '@/components/admin/ui';

export const metadata = { title: 'My account' };

export default async function AccountPage() {
  const me = await requireUser();
  return (
    <>
      <PageTitle title="My account" sub={`${me.name} · ${me.email} · ${me.role.replace('_', ' ')}`} />
      <Card title="Change password"><PasswordForm /></Card>
    </>
  );
}
