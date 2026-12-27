import { query } from '@/lib/db';
import { requireUser } from '@/lib/server/auth';
import { parseSections, roleSections, SECTIONS } from '@/lib/sections';
import { AccessToggles } from '@/components/admin/Permissions';
import { Empty, PageTitle } from '@/components/admin/ui';

export const metadata = { title: 'Open sections' };
export const dynamic = 'force-dynamic';

/** For a staff member the super admin lets hand out some sections: just those sections, nothing about PINs or roles. */
export default async function AccessPage() {
  const me = await requireUser((u) => u.role !== 'super_admin' && u.grants.length > 0);
  const people = await query<{ id: number; name: string; job_title: string | null; role: string; sections: string | null }>(
    "SELECT id, name, job_title, role, sections FROM users WHERE is_active = 1 AND role <> 'super_admin' AND id <> ? ORDER BY name", [me.id]);
  const sections = SECTIONS.filter((s) => me.grants.includes(s.key)).map(({ key, label, hint }) => ({ key, label, hint }));
  return (
    <>
      <PageTitle title="Open sections" sub="Choose who in the team works on these parts of the ERP." />
      {people.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {people.map((p) => <AccessToggles key={p.id} person={{ id: p.id, name: p.name, title: p.job_title || p.role.replace('_', ' ') }} sections={sections} open={parseSections(p.sections) ?? roleSections(p.role)} />)}
        </div>
      ) : <Empty>No other staff yet.</Empty>}
    </>
  );
}
