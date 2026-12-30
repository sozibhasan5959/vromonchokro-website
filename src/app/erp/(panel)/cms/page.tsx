import { query } from '@/lib/db';
import { CMS_AREAS, areaOf } from '@/lib/cms';
import { DICTIONARIES } from '@/lib/dictionary';
import { PART_LINES } from '@/lib/site-parts';
import { can, mayOpen, requireUser } from '@/lib/server/auth';
import { CmsBoard, type CmsPart } from '@/components/admin/CmsBoard';
import { PageTitle } from '@/components/admin/ui';

export const metadata = { title: 'Website CMS' };

/** Every part of the website in one place: links to its editors, its settings, and all its texts. */
export default async function CmsPage() {
  const me = await requireUser(can.use('customize'));
  const [rows, banners] = await Promise.all([
    query<{ setting_key: string; setting_value: string }>('SELECT setting_key, setting_value FROM settings'),
    query<{ id: number; page_key: string }>('SELECT id, page_key FROM page_seo').catch(() => []),
  ]);
  const read = (k: string): Record<string, unknown> => { try { return JSON.parse(rows.find((r) => r.setting_key === k)?.setting_value || '{}'); } catch { return {}; } };
  const o = read('ui_text') as { bn?: Record<string, string>; en?: Record<string, string> };
  const bn: Record<string, string> = { ...(DICTIONARIES.bn as Record<string, string>), ...PART_LINES.bn };
  const en: Record<string, string> = { ...(DICTIONARIES.en as Record<string, string>), ...PART_LINES.en };
  const texts = Object.keys(bn).map((key) => ({ key, area: areaOf(key), bn: bn[key], en: en[key] || '' })).filter((t) => t.area);
  const settings = can.manageSettings(me);
  const parts: CmsPart[] = CMS_AREAS.map((a) => ({
    key: a.key, title: a.title, bn: a.bn, view: a.view,
    links: a.links.map((l) => { const id = l.href.startsWith('page:') ? banners.find((b) => b.page_key === l.href.slice(5))?.id : 0; return { label: l.label, hint: l.hint, href: id ? `/erp/r/page-seo/${id}` : l.href }; }).filter((l) => l.href.startsWith('/') && mayOpen(me, l.href)),
    // A settings block may hold keys (media, telegram): only the plain website ones listed in CMS_AREAS come here.
    settings: settings ? (a.settings || []).map((k) => ({ key: k, value: read(k) })) : [],
  }));
  return (
    <>
      <PageTitle title="Website CMS" sub="The whole website, part by part. Open a part, change it, save. It shows on the website within a few seconds." />
      <CmsBoard parts={parts} texts={texts} overrides={{ bn: o.bn || {}, en: o.en || {} }} />
    </>
  );
}
