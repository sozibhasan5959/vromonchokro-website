import 'server-only';
import { revalidateTag } from 'next/cache';
import { execute, query, queryOne } from '../db';
import { columnsOf, scopeOf, type Field, type Resource } from '../admin/resources';
import { groupOf, isOff } from '../doc-library';
import { cleanHtml, cleanText } from './sanitize';
import { HttpError } from './api';

type Row = Record<string, any>;
const PAGE = 25;
const id = (s: string) => '`' + s.replace(/`/g, '') + '`'; // column names come from config only

const tableColumns = new Map<string, Set<string>>();
async function columnsFor(table: string) {
  if (!tableColumns.has(table)) {
    const rows = await query<{ c: string }>('SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [table]);
    tableColumns.set(table, new Set(rows.map((r) => r.c)));
  }
  return tableColumns.get(table)!;
}

export async function listRows(r: Resource, opts: { q?: string; page?: number; filters?: Record<string, string> }) {
  const where: string[] = [];
  const params: (string | number)[] = [];
  const scope = scopeOf(r);
  if (scope) { where.push(scope.where); params.push(...Object.values(scope.values)); }
  if (opts.q && r.search?.length) {
    where.push('(' + r.search.map((c) => `${id(c)} LIKE ?`).join(' OR ') + ')');
    r.search.forEach(() => params.push(`%${opts.q}%`));
  }
  for (const f of r.filters || []) {
    const v = opts.filters?.[f.col];
    if (v && f.options.some((o) => o.value === v)) { where.push(`${id(f.col)} = ?`); params.push(v); }
  }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const page = Math.max(1, Math.floor(Number(opts.page)) || 1);
  const [{ n }] = await query<{ n: number }>(`SELECT COUNT(*) AS n FROM ${id(r.table)} ${w}`, params);
  const rows = await query<Row>(`SELECT * FROM ${id(r.table)} ${w} ORDER BY ${r.orderBy} LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params);
  return { rows, total: Number(n), page, pages: Math.max(1, Math.ceil(Number(n) / PAGE)) };
}

export async function getRow(r: Resource, rowId: number) {
  const scope = scopeOf(r);
  return queryOne<Row>(`SELECT * FROM ${id(r.table)} WHERE id = ?${scope ? ' AND ' + scope.where : ''}`, [rowId, ...(scope ? Object.values(scope.values) : [])]);
}

export async function relationOptions(r: Resource) {
  const out: Record<string, { value: number; label: string }[]> = {};
  for (const f of r.fields) {
    if (f.type !== 'relation' || !f.relation) continue;
    const rel = f.relation;
    const rows = await query<Row>(`SELECT id, ${id(rel.label)} AS label FROM ${id(rel.table)} ${rel.where ? 'WHERE ' + rel.where : ''} ORDER BY ${id(rel.label)}`);
    out[f.name] = rows.map((x) => ({ value: x.id, label: String(x.label ?? `#${x.id}`) }));
  }
  return out;
}

// ---------- validation ----------

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DT = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(:\d{2})?$/;
const isPathOrUrl = (v: string) => /^\/(?!\/)/.test(v) || /^https?:\/\/[^\s]+$/.test(v);
const isImageRef = (v: string) => /^\/(seed|uploads|brand)\/[^\s<>"']+$/.test(v) || /^https:\/\/[^\s<>"']+$/.test(v);

function coerce(f: Field, col: string, raw: unknown, errors: Record<string, string>): unknown {
  const empty = raw === undefined || raw === null || raw === '';
  const fail = (msg: string) => { errors[col] = msg; return undefined; };
  const requiredHere = f.required && (!f.i18n || col.endsWith('_bn'));
  if (empty && f.type !== 'checkbox' && f.type !== 'gallery' && f.type !== 'repeater' && f.type !== 'docs') return requiredHere ? fail('Required') : null;

  switch (f.type) {
    case 'text': case 'textarea': case 'lines': {
      const v = cleanText(raw, f.max ?? 20000);
      return v || (requiredHere ? fail('Required') : null);
    }
    case 'slug': {
      const v = String(raw).trim().toLowerCase();
      return SLUG.test(v) && v.length <= 160 ? v : fail('Use lowercase English letters, numbers and single hyphens');
    }
    case 'richtext': {
      const v = cleanHtml(String(raw));
      return v || (requiredHere ? fail('Required') : null);
    }
    case 'number': {
      const n = Number(raw);
      return Number.isInteger(n) && n >= -1e6 && n <= 1e7 ? n : fail('Enter a whole number');
    }
    case 'money': {
      const n = Number(String(raw).replace(/,/g, ''));
      return Number.isFinite(n) && n >= 0 && n < 1e10 ? Math.round(n * 100) / 100 : fail('Enter an amount');
    }
    case 'checkbox': return raw === true || raw === 1 || raw === '1' || raw === 'on' ? 1 : 0;
    case 'select': {
      const v = String(raw);
      return f.options?.some((o) => o.value === v) ? (f.name === 'status_code' ? Number(v) : v) : fail('Choose an option');
    }
    case 'relation': {
      const n = Number(raw);
      return Number.isInteger(n) && n > 0 ? n : fail('Invalid choice');
    }
    case 'datetime': {
      const m = DT.exec(String(raw).trim());
      return m ? `${m[1]} ${m[2]}${m[3] || ':00'}` : fail('Invalid date and time');
    }
    case 'date': return /^\d{4}-\d{2}-\d{2}$/.test(String(raw)) ? String(raw) : fail('Invalid date');
    case 'url': {
      const v = String(raw).trim();
      return v.length <= (f.max ?? 500) && isPathOrUrl(v) ? v : fail('Use a path starting with / or a full http(s) URL');
    }
    case 'video': {
      const v = String(raw).trim();
      return v.length <= (f.max ?? 500) && (/^\/uploads\/[^\s<>"']+$/.test(v) || /^https:\/\/[^\s<>"']+$/.test(v)) ? v : fail('Pick a video from the library or paste an https:// link');
    }
    case 'image': {
      const v = String(raw).trim();
      return isImageRef(v) ? v : fail('Pick an image from the media library or paste an https URL');
    }
    case 'gallery': {
      const arr = Array.isArray(raw) ? raw : [];
      const clean = arr.map((x) => String(x).trim()).filter(isImageRef).slice(0, 80);
      return clean.length ? JSON.stringify(clean) : null;
    }
    case 'docs': {
      const rows = (Array.isArray(raw) ? raw : []).filter((x) => x && typeof x === 'object').slice(0, 60).map((x: Row) => ({
        label_bn: cleanText(x.label_bn, 190), label_en: cleanText(x.label_en, 190), note_bn: cleanText(x.note_bn, 300), note_en: cleanText(x.note_en, 300),
        required: isOff(x.required) ? 'no' : 'yes', for: groupOf(x.for), show: isOff(x.show) ? 'no' : 'yes',
      })).filter((x) => x.label_bn || x.label_en);
      return rows.length ? JSON.stringify(rows) : null;
    }
    case 'repeater': {
      const arr = Array.isArray(raw) ? raw : [];
      const subs = f.subfields || [];
      const clean = arr
        .filter((x) => x && typeof x === 'object')
        .map((x) => Object.fromEntries(subs.map((s) => [s.name, s.images
          ? String((x as Row)[s.name] ?? '').split('\n').map((v) => v.trim()).filter(isImageRef).slice(0, 20).join('\n')
          : cleanText((x as Row)[s.name], 5000)])))
        .filter((x) => Object.values(x).some(Boolean))
        .slice(0, 60);
      return clean.length ? JSON.stringify(clean) : null;
    }
  }
}

export function validate(r: Resource, input: Row) {
  const errors: Record<string, string> = {};
  const data: Row = {};
  for (const f of r.fields) {
    for (const col of columnsOf(f)) {
      if (!(col in input) && f.type !== 'checkbox') continue; // partial updates keep other columns
      const v = coerce(f, col, input[col], errors);
      if (!(col in errors)) data[col] = v;
    }
  }
  if (data.status === 'scheduled' && !data.publish_at && !('publish_at' in errors)) errors.publish_at = 'Set a publish time for scheduled content';
  if (data.end_at && data.start_at && data.end_at < data.start_at) errors.end_at = 'End must be after start';
  if (r.table === 'offers') {
    if (typeof data.promo_code === 'string') {
      data.promo_code = data.promo_code.toUpperCase().replace(/\s+/g, '');
      if (!/^[A-Z0-9-]{3,40}$/.test(data.promo_code)) errors.promo_code = '3-40 capital letters, numbers or hyphens';
    }
    if (data.discount_type === 'percent' && Number(data.discount_value) > 100) errors.discount_value = 'At most 100%';
    if (data.discount_type && data.discount_type !== 'none' && !(Number(data.discount_value) > 0)) errors.discount_value = 'Enter the discount';
    if (data.valid_from && data.valid_until && data.valid_until < data.valid_from) errors.valid_until = 'Must be on or after the start date';
    if (data.usage_limit !== undefined && data.usage_limit !== null && data.usage_limit < 1) errors.usage_limit = 'At least 1, or leave empty';
  }
  if (r.table === 'expenses' && typeof data.invoice_no === 'string') data.invoice_no = data.invoice_no.toUpperCase();
  if (data.rating !== undefined && data.rating !== null && (data.rating < 1 || data.rating > 5)) errors.rating = '1 to 5';
  return { data, errors };
}

// ---------- writes ----------

function revalidate() {
  revalidateTag('content');
}

async function withAudit(r: Resource, data: Row, userId: number, isCreate: boolean) {
  const cols = await columnsFor(r.table);
  if (cols.has('updated_by')) data.updated_by = userId;
  if (isCreate && cols.has('created_by')) data.created_by = userId;
  const scope = scopeOf(r);
  if (isCreate && scope) Object.assign(data, scope.values);
  for (const k of Object.keys(data)) if (!cols.has(k) || data[k] === undefined) delete data[k];
  return cols;
}

function dupMessage(err: any): HttpError | null {
  if (err?.code === 'ER_DUP_ENTRY') {
    const key = /for key '(?:[^.]+\.)?([^']+)'/.exec(err.sqlMessage || '')?.[1] || '';
    const field = key.includes('code') ? 'promo_code' : key.includes('slug') ? 'slug' : key.includes('page_key') ? 'page_key' : key.includes('from_path') ? 'from_path' : key;
    return new HttpError(409, 'This value is already used', { [field]: 'Already used by another item' });
  }
  return null;
}

export async function createRow(r: Resource, input: Row, userId: number) {
  const { data, errors } = validate(r, input);
  if (Object.keys(errors).length) throw new HttpError(422, 'Please fix the highlighted fields', errors);
  const cols = await withAudit(r, data, userId, true);
  const keys = Object.keys(data);
  const pub = cols.has('published_at') && data.status === 'published';
  try {
    const res = await execute(
      `INSERT INTO ${id(r.table)} (${keys.map(id).join(', ')}${pub ? ', published_at' : ''}) VALUES (${keys.map(() => '?').join(', ')}${pub ? ', NOW()' : ''})`,
      keys.map((k) => data[k]),
    );
    revalidate();
    return res.insertId;
  } catch (e) {
    throw dupMessage(e) || e;
  }
}

export async function updateRow(r: Resource, rowId: number, input: Row, userId: number) {
  const existing = await getRow(r, rowId);
  if (!existing) throw new HttpError(404, 'Not found');
  const { data, errors } = validate(r, input);
  if (Object.keys(errors).length) throw new HttpError(422, 'Please fix the highlighted fields', errors);
  const cols = await withAudit(r, data, userId, false);
  if (r.table === 'menu_items' && data.parent_id === rowId) throw new HttpError(422, 'An item cannot be its own parent', { parent_id: 'Invalid' });
  const keys = Object.keys(data);
  if (!keys.length) return;
  const setPub = cols.has('published_at') && data.status === 'published' && !existing.published_at;
  try {
    await execute(`UPDATE ${id(r.table)} SET ${keys.map((k) => `${id(k)} = ?`).join(', ')}${setPub ? ', published_at = NOW()' : ''} WHERE id = ?`, [...keys.map((k) => data[k]), rowId]);
  } catch (e) {
    throw dupMessage(e) || e;
  }
  revalidate();
}

export async function deleteRow(r: Resource, rowId: number) {
  if (r.canDelete === false) throw new HttpError(405, 'This item cannot be deleted. Hide it instead.');
  const existing = await getRow(r, rowId);
  if (!existing) throw new HttpError(404, 'Not found');
  try {
    await execute(`DELETE FROM ${id(r.table)} WHERE id = ?`, [rowId]);
  } catch (e: any) {
    if (e?.code === 'ER_ROW_IS_REFERENCED_2') throw new HttpError(409, 'Other content still uses this item. Reassign or delete that first.');
    throw e;
  }
  revalidate();
  return existing;
}

export async function reorderRows(r: Resource, ids: number[]) {
  if (!r.sortable) throw new HttpError(400, 'Not sortable');
  const clean = ids.map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 500);
  // Single statement so a partial failure cannot leave a half-applied order.
  if (!clean.length) return;
  await execute(
    `UPDATE ${id(r.table)} SET sort_order = CASE id ${clean.map(() => 'WHEN ? THEN ?').join(' ')} ELSE sort_order END WHERE id IN (${clean.map(() => '?').join(',')})`,
    [...clean.flatMap((v, i) => [v, (i + 1) * 10]), ...clean],
  );
  revalidate();
}
