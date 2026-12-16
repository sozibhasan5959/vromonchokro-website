import path from 'node:path';
import Link from 'next/link';
import { query, queryOne } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { encryptionReady } from '@/lib/server/secret-box';
import { siteUrl } from '@/lib/seo';
import { Card, PageTitle } from '@/components/admin/ui';
import { VerificationFiles } from '@/components/admin/VerificationFiles';

export const metadata = { title: 'SEO & go-live' };
export const dynamic = 'force-dynamic';

type Status = 'ok' | 'warn' | 'todo';
type Item = { label: string; status: Status; detail: string; href?: string };

const CONTENT = [
  { table: 'tours', name: 'title_en', label: 'Tours', href: '/erp/r/tours' },
  { table: 'events', name: 'title_en', label: 'Events', href: '/erp/r/events' },
  { table: 'visas', name: 'title_en', label: 'Visas', href: '/erp/r/visas' },
  { table: 'properties', name: 'name_en', label: 'Resorts & houseboats', href: '/erp/r/properties' },
  { table: 'destinations', name: 'name_en', label: 'Destinations', href: '/erp/r/destinations' },
  { table: 'blog_posts', name: 'title_en', label: 'Blog posts', href: '/erp/r/blog' },
];

export default async function SeoPage() {
  await requireUser(can.manageSettings);
  const rows = await query<{ setting_key: string; setting_value: string }>("SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('seo','business','verification_files')");
  const s: Record<string, Record<string, unknown> & { length?: number }> = {};
  for (const r of rows) { try { s[r.setting_key] = JSON.parse(r.setting_value); } catch { /* skip */ } }
  const seo = (s.seo || {}) as Record<string, string | boolean>;
  const biz = (s.business || {}) as Record<string, string>;
  const files = (Array.isArray(s.verification_files) ? s.verification_files : []) as { name: string; added_at: string }[];
  const origin = siteUrl(seo as { site_url?: string });
  const envSite = process.env.SITE_URL || '';

  const manual = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM payment_methods WHERE is_enabled = 1").catch(() => null);
  const pins = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE is_active = 1 AND pin_hash IS NOT NULL").catch(() => null);
  const gaps = await Promise.all(CONTENT.map(async (c) => {
    const r = await queryOne<{ en: number; desc: number }>(
      `SELECT SUM(${c.name} IS NULL OR ${c.name} = '') AS en, SUM((seo_description_bn IS NULL OR seo_description_bn = '') AND (seo_description_en IS NULL OR seo_description_en = '')) AS \`desc\` FROM ${c.table} WHERE status = 'published'`,
    ).catch(() => null);
    return { ...c, en: Number(r?.en || 0), desc: Number(r?.desc || 0) };
  }));
  const uploadDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || './storage/uploads');
  const uploadInside = uploadDir.startsWith(process.cwd() + path.sep);

  const items: Item[] = [
    { label: 'Site address (SITE_URL)', status: envSite.startsWith('https://') ? 'ok' : 'todo', detail: envSite ? `SITE_URL = ${envSite}. Canonical links, sitemap and social previews use ${origin}.` : `SITE_URL environment variable is not set; using ${origin}. Set it in Hostinger to the final https address when the domain is connected.` },
    { label: 'Search engines allowed', status: seo.robots_noindex ? 'todo' : 'ok', detail: seo.robots_noindex ? 'The "hide from search engines" switch is ON. Turn it off on launch day, or Google will not index anything.' : 'The site can be indexed.', href: '/erp/settings?tab=seo' },
    { label: 'Default title & description', status: seo.default_title_bn && seo.default_title_en && seo.default_description_bn && seo.default_description_en ? 'ok' : 'warn', detail: 'Used by any page without its own SEO text. Fill both languages.', href: '/erp/settings?tab=seo' },
    { label: 'Social share image', status: seo.og_image ? 'ok' : 'warn', detail: 'Shown when a link is shared on Facebook, WhatsApp or Messenger. 1200 × 630 px works best.', href: '/erp/settings?tab=seo' },
    { label: 'Google Search Console verified', status: files.some((f) => f.name.startsWith('google')) || seo.google_site_verification ? 'ok' : 'todo', detail: 'Upload the HTML file below, or paste the HTML-tag code in Settings.' },
    { label: 'Google Analytics', status: seo.google_analytics_id ? 'ok' : 'warn', detail: seo.google_analytics_id ? `Tracking with ${seo.google_analytics_id}.` : 'Optional, but you will have no visitor numbers without it.', href: '/erp/settings?tab=seo' },
    { label: 'Business details for Google', status: biz.name_en && biz.phone_primary && biz.address_en ? 'ok' : 'warn', detail: 'Name, phone and address feed the structured data Google shows in results.', href: '/erp/settings?tab=business' },
    { label: 'Payment methods', status: Number(manual?.n || 0) > 0 ? 'ok' : 'todo', detail: `${manual?.n ?? 0} method(s) enabled for customers.`, href: '/erp/payment-settings' },
    { label: 'Payment encryption key', status: encryptionReady() ? 'ok' : 'warn', detail: encryptionReady() ? 'PAYMENT_ENCRYPTION_KEY is set.' : 'Needed only for SSLCommerz or EPS. Add PAYMENT_ENCRYPTION_KEY (32+ random characters) in Hostinger.' },
    { label: 'Recovery PIN variable removed', status: process.env.ERP_OWNER_PIN ? 'warn' : 'ok', detail: process.env.ERP_OWNER_PIN ? 'ERP_OWNER_PIN is still set. After signing in with it, delete it from Hostinger environment variables and change your PIN in My account.' : 'No recovery PIN is set in the environment.' },
    { label: 'Setup token removed', status: process.env.ADMIN_SETUP_TOKEN ? 'warn' : 'ok', detail: process.env.ADMIN_SETUP_TOKEN ? 'ADMIN_SETUP_TOKEN is still set. Delete it from Hostinger environment variables (first-run setup is already done).' : 'First-run setup is closed.' },
    { label: 'Uploads stored safely', status: uploadInside ? 'warn' : 'ok', detail: uploadInside ? `Uploads are in ${uploadDir}, inside the app folder. A redeploy can delete them. Set UPLOAD_DIR to a folder outside the app (for example /home/<user>/vc-uploads).` : `Uploads are in ${uploadDir}.` },
    { label: 'Staff can sign in with PIN', status: Number(pins?.n || 0) > 0 ? 'ok' : 'warn', detail: `${pins?.n ?? 0} active staff member(s) have a PIN.`, href: '/erp/users' },
  ];
  const done = items.filter((i) => i.status === 'ok').length;
  const icon = { ok: '✓', warn: '!', todo: '✕' };
  const tone = { ok: 'bg-forest-100 text-forest-800', warn: 'bg-amber-100 text-amber-800', todo: 'bg-ember-100 text-ember-700' };

  return (
    <>
      <PageTitle title="SEO & go-live" sub={`Everything Google needs, and a checklist before you open the site to the public. ${done} of ${items.length} done.`} />
      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Card title="Go-live checklist">
          <ul className="divide-y divide-ink-100" data-testid="golive">
            {items.map((i) => (
              <li key={i.label} className="flex gap-3 py-3">
                <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${tone[i.status]}`} aria-label={i.status}>{icon[i.status]}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink-900">{i.label}</p>
                  <p className="mt-0.5 break-words text-sm text-ink-500">{i.detail}</p>
                </div>
                {i.href ? <Link href={i.href} className="shrink-0 self-center text-sm font-semibold text-forest-700 hover:underline">Fix</Link> : null}
              </li>
            ))}
          </ul>
        </Card>
        <div className="space-y-6">
          <Card title="Search Console verification file">
            <VerificationFiles origin={origin} files={files} />
          </Card>
          <Card title="Submit to Google">
            <ol className="list-decimal space-y-2 pl-5 text-sm text-ink-700">
              <li>Open Google Search Console, choose <b>URL prefix</b> and enter <code className="rounded bg-sand-100 px-1">{origin}/</code>.</li>
              <li>Pick <b>HTML file</b>, download the file Google gives you, and upload it above without renaming it.</li>
              <li>Click the file link above to check it opens, then click <b>Verify</b> in Search Console.</li>
              <li>In Search Console go to <b>Sitemaps</b> and submit <code className="rounded bg-sand-100 px-1">{origin}/sitemap.xml</code>.</li>
            </ol>
            <p className="mt-3 text-sm text-ink-500">Useful links: <a className="text-forest-700 hover:underline" href={`${origin}/sitemap.xml`} target="_blank" rel="noreferrer">sitemap.xml</a> · <a className="text-forest-700 hover:underline" href={`${origin}/robots.txt`} target="_blank" rel="noreferrer">robots.txt</a> · <Link className="text-forest-700 hover:underline" href="/erp/r/page-seo">Page SEO</Link> · <Link className="text-forest-700 hover:underline" href="/erp/r/redirects">Redirects</Link></p>
          </Card>
          <Card title="Missing English text & SEO descriptions">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-ink-500"><tr><th className="py-1">Published</th><th className="py-1 text-right">No English title</th><th className="py-1 text-right">No SEO description</th></tr></thead>
              <tbody>
                {gaps.map((g) => (
                  <tr key={g.table} className="border-t border-ink-100">
                    <td className="py-2"><Link href={g.href} className="font-medium text-forest-700 hover:underline">{g.label}</Link></td>
                    <td className={`py-2 text-right ${g.en ? 'font-semibold text-amber-700' : 'text-ink-500'}`}>{g.en}</td>
                    <td className={`py-2 text-right ${g.desc ? 'font-semibold text-amber-700' : 'text-ink-500'}`}>{g.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-ink-500">Pages without an SEO description fall back to an excerpt of their text, so this is a quality item, not a blocker.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
