import Link from 'next/link';
import { query } from '@/lib/db';
import { SETTING_GROUPS } from '@/lib/admin/settings';
import { can, requireUser } from '@/lib/server/auth';
import { SettingsForm } from '@/components/admin/SettingsForm';
import { PageTitle } from '@/components/admin/ui';
import { cn } from '@/lib/cn';

export const metadata = { title: 'Settings' };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireUser(can.manageSettings);
  const { tab } = await searchParams;
  const g = SETTING_GROUPS.find((x) => x.key === tab) || SETTING_GROUPS[0];
  const row = (await query<{ setting_value: string }>('SELECT setting_value FROM settings WHERE setting_key = ?', [g.key]))[0];
  let value: unknown = g.list ? [] : {};
  try { if (row) value = JSON.parse(row.setting_value); } catch { /* keep default */ }
  return (
    <>
      <PageTitle title="Settings" sub="Changes go live on the site within a few seconds." />
      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto lg:flex-col">
          {SETTING_GROUPS.map((x) => (
            <Link key={x.key} href={`/admin/settings?tab=${x.key}`} aria-current={x.key === g.key ? 'page' : undefined}
              className={cn('whitespace-nowrap rounded-md px-3 py-2 text-sm', x.key === g.key ? 'bg-white font-semibold text-forest-900 shadow-sm' : 'text-ink-700 hover:bg-white/60')}>{x.label}</Link>
          ))}
        </nav>
        <SettingsForm key={g.key} group={g.key} value={value} />
      </div>
    </>
  );
}
