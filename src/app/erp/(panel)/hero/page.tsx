import { query, queryOne } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { heroConfig } from '@/lib/hero';
import { HeroEditor, type HeroSlideRow } from '@/components/admin/HeroEditor';
import { PageTitle } from '@/components/admin/ui';

export const metadata = { title: 'Hero section' };

export default async function HeroPage() {
  await requireUser(can.use('homepage'));
  const [cfgRow, home, slides] = await Promise.all([
    queryOne<{ setting_value: string }>("SELECT setting_value FROM settings WHERE setting_key = 'hero'"),
    queryOne<{ heading_bn: string | null; heading_en: string | null; subheading_bn: string | null; subheading_en: string | null }>("SELECT heading_bn, heading_en, subheading_bn, subheading_en FROM home_sections WHERE section_key = 'hero'"),
    query<HeroSlideRow>('SELECT id, title_bn, title_en, image, status, sort_order FROM hero_slides ORDER BY sort_order, id'),
  ]);
  let raw: unknown = {};
  try { raw = JSON.parse(cfgRow?.setting_value || '{}'); } catch { /* defaults */ }
  return (
    <>
      <PageTitle title="Hero section" sub="The big first screen of the homepage: sliding photos or a cinematic background video, and the text on top of it." />
      <HeroEditor
        initial={heroConfig(raw)}
        texts={{ heading_bn: home?.heading_bn || '', heading_en: home?.heading_en || '', sub_bn: home?.subheading_bn || '', sub_en: home?.subheading_en || '' }}
        slides={slides}
      />
    </>
  );
}
