import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { findRedirect } from '@/lib/repos/content';
import { execute } from '@/lib/db';
import { lp, isLocale } from '@/lib/i18n';

// Any path that matches no page lands here: check the admin-managed redirects table, otherwise 404.
export default async function CatchAll({ params }: { params: Promise<{ locale: string; rest: string[] }> }) {
  const { locale, rest } = await params;
  if (!isLocale(locale)) notFound();
  const path = '/' + rest.map((s) => decodeURIComponent(s)).join('/').replace(/\/+$/, '');
  const hit = await findRedirect(path.normalize('NFC'));
  if (!hit) notFound();
  execute('UPDATE redirects SET hits = hits + 1 WHERE id = ?', [hit.id]).catch(() => {});
  const target = /^https?:\/\//.test(hit.to_path) ? hit.to_path : lp(locale, hit.to_path);
  if (Number(hit.status_code) === 302) redirect(target);
  permanentRedirect(target);
}
