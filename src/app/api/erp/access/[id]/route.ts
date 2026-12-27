import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { parseSections, roleSections, sectionLabel, SECTION_KEYS } from '@/lib/sections';

/**
 * PATCH { section, on }: open or close one section for a staff member. For people the super admin trusts with it:
 * only the sections listed in their own `grants`, never for themselves or for a super admin.
 */
export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const me = await adminGuard(req, (u) => u.role === 'super_admin' || u.grants.length > 0);
    const id = parseId((await params).id);
    const b = await readJson(req);
    const section = String(b.section || '');
    if (!(me.role === 'super_admin' ? SECTION_KEYS : me.grants).includes(section)) throw new HttpError(403, 'This is not open for you');
    const u = await queryOne<{ role: string; sections: string | null }>('SELECT role, sections FROM users WHERE id = ? AND is_active = 1', [id]);
    if (!u) throw new HttpError(404, 'Not found');
    if (id === me.id || u.role === 'super_admin') throw new HttpError(403, 'This is not open for you');
    const now = new Set(parseSections(u.sections) ?? roleSections(u.role));
    if (b.on) now.add(section); else now.delete(section);
    await execute('UPDATE users SET sections = ? WHERE id = ?', [JSON.stringify(SECTION_KEYS.filter((k) => now.has(k))), id]);
    await logActivity(me.id, b.on ? 'section_open' : 'section_close', 'user', String(id), { section: sectionLabel(section) });
    return json({ ok: true });
  });
}
