import { queryOne } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { customizeConfig } from '@/lib/theme';
import { CustomizeForm } from '@/components/admin/CustomizeForm';
import { PageTitle } from '@/components/admin/ui';

export const metadata = { title: 'Customize' };

export default async function CustomizePage() {
  await requireUser(can.use('customize'));
  const row = await queryOne<{ setting_value: string }>("SELECT setting_value FROM settings WHERE setting_key = 'customize'");
  let raw: unknown = {};
  try { raw = JSON.parse(row?.setting_value || '{}'); } catch { /* defaults */ }
  return (
    <>
      <PageTitle title="Customize" sub="Website colours and the buttons in the header. Changes show on every page as soon as you save." />
      <CustomizeForm initial={customizeConfig(raw)} />
    </>
  );
}
