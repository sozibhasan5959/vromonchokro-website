import 'server-only';
import { query } from '../db';

export const ENQ_STATUSES = ['new', 'contacted', 'follow_up', 'confirmed', 'cancelled'] as const;
export const ENQ_KINDS = ['booking', 'custom', 'visa', 'property', 'general', 'question'] as const;

export type EnqFilter = { status?: string; kind?: string; q?: string; from?: string; to?: string; assigned?: string };

export function enquiryWhere(f: EnqFilter, scope = '1 = 1') {
  const where: string[] = [scope];
  const params: (string | number)[] = [];
  if (f.status && (ENQ_STATUSES as readonly string[]).includes(f.status)) { where.push('e.status = ?'); params.push(f.status); }
  if (f.kind && (ENQ_KINDS as readonly string[]).includes(f.kind)) { where.push('e.kind = ?'); params.push(f.kind); }
  if (f.q) { where.push('(e.reference LIKE ? OR e.name LIKE ? OR e.phone LIKE ? OR e.email LIKE ? OR e.item_title LIKE ?)'); for (let i = 0; i < 5; i++) params.push(`%${f.q.slice(0, 80)}%`); }
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) { where.push('e.created_at >= ?'); params.push(`${f.from} 00:00:00`); }
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) { where.push('e.created_at <= ?'); params.push(`${f.to} 23:59:59`); }
  if (/^\d+$/.test(f.assigned || '')) { where.push('e.assigned_to = ?'); params.push(Number(f.assigned)); }
  if (f.assigned === 'none') where.push('e.assigned_to IS NULL');
  return { sql: where.length ? 'WHERE ' + where.join(' AND ') : '', params };
}

export async function listEnquiries(f: EnqFilter, page: number, scope?: string) {
  page = Math.max(1, Math.floor(page) || 1);
  const w = enquiryWhere(f, scope);
  const [{ n }] = await query<{ n: number }>(`SELECT COUNT(*) AS n FROM enquiries e ${w.sql}`, w.params);
  const rows = await query<Record<string, any>>(
    `SELECT e.*, u.name AS assignee FROM enquiries e LEFT JOIN users u ON u.id = e.assigned_to ${w.sql} ORDER BY e.id DESC LIMIT 30 OFFSET ${(Math.max(1, page) - 1) * 30}`,
    w.params,
  );
  return { rows, total: Number(n), page, pages: Math.max(1, Math.ceil(Number(n) / 30)) };
}
