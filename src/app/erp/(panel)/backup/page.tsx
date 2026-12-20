import { Download } from 'lucide-react';
import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { Card, PageTitle, btn } from '@/components/admin/ui';

export const metadata = { title: 'Backup & export' };

export default async function BackupPage() {
  await requireUser(can.backup);
  const [{ size }] = await query<{ size: number }>('SELECT ROUND(SUM(DATA_LENGTH + INDEX_LENGTH) / 1024 / 1024, 2) AS size FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()');
  const last = await query<{ created_at: string; name: string }>("SELECT l.created_at, u.name FROM activity_logs l LEFT JOIN users u ON u.id = l.user_id WHERE l.action = 'backup' ORDER BY l.id DESC LIMIT 1");
  return (
    <>
      <PageTitle title="Backup & export" sub={`Database size about ${size} MB.${last[0] ? ` Last download: ${last[0].created_at.slice(0, 16)} by ${last[0].name}.` : ''}`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Database">
          <p className="text-sm leading-relaxed text-ink-700">Downloads a complete SQL file with all content, enquiries, settings and users (password hashes only). Store it somewhere private: it contains customer phone numbers.</p>
          <a href="/api/erp/backup" className={`${btn.primary} mt-4`}><Download className="size-4" />Download SQL backup</a>
          <p className="mt-4 text-xs text-ink-500">To restore: hPanel &gt; Databases &gt; phpMyAdmin &gt; select the database &gt; Import &gt; choose the file. Restoring replaces the current data.</p>
        </Card>
        <Card title="Spreadsheets">
          <div className="flex flex-wrap gap-2">
            <a href="/api/erp/enquiries/export" className={btn.secondary}><Download className="size-4" />Enquiries CSV</a>
            <a href="/api/erp/subscribers/export" className={btn.secondary}><Download className="size-4" />Subscribers CSV</a>
          </div>
        </Card>
        <Card title="Uploaded images" className="lg:col-span-2">
          <p className="text-sm leading-relaxed text-ink-700">Uploaded files are stored on the server in the folder shown under SEO &gt; Go-live checklist (outside the app folder, so deploys keep them), not in the database. Back that folder up as well, for example with hPanel &gt; Files &gt; Backups, or by downloading it as a zip from File Manager. Hostinger&apos;s automatic daily/weekly backups also cover both, depending on your plan.</p>
        </Card>
      </div>
    </>
  );
}
