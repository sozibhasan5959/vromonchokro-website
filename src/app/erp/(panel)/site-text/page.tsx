import { queryOne } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { DICTIONARIES } from '@/lib/dictionary';
import { PART_LINES } from '@/lib/site-parts';
import { SiteTextForm } from '@/components/admin/SiteTextForm';
import { PageTitle } from '@/components/admin/ui';

export const metadata = { title: 'Website text' };

export default async function SiteTextPage() {
  await requireUser(can.use('customize'));
  const row = await queryOne<{ setting_value: string }>("SELECT setting_value FROM settings WHERE setting_key = 'ui_text'");
  let o: { bn?: Record<string, string>; en?: Record<string, string> } = {};
  try { o = JSON.parse(row?.setting_value || '{}'); } catch { /* defaults */ }
  const bn: Record<string, string> = { ...(DICTIONARIES.bn as Record<string, string>), ...PART_LINES.bn };
  const en: Record<string, string> = { ...(DICTIONARIES.en as Record<string, string>), ...PART_LINES.en };
  const rows = Object.keys(bn).map((key) => ({ key, bn: bn[key], en: en[key] }));
  return (
    <>
      <PageTitle title="Website text" sub="Buttons, labels and messages on the website (everything that is not a tour, page or setting). Leave a box empty to keep the default shown in grey." />
      <SiteTextForm rows={rows} overrides={{ bn: o.bn || {}, en: o.en || {} }} />
    </>
  );
}
