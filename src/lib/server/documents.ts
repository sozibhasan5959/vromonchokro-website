import 'server-only';
import crypto from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { execute, query, queryOne } from '../db';
import { DOC_GROUP_LABEL, groupOf, isOff, type DocGroup } from '../doc-library';
import { uploadRoot, sniffType } from './uploads';
import type { Booking } from './bookings';

/**
 * Customer documents (passport copy, photo, NID, bank statement...).
 * The checklist comes from the booked visa / tour / event ("Documents to collect" in the ERP) plus extra items
 * staff add on the booking. Files live in a private folder, never under /uploads, and are served only to staff.
 */
export type DocItem = { key: string; label_bn: string; label_en: string; note_bn: string; note_en: string; required: boolean; /** Who needs it: everyone, job holders, students ... */ group: DocGroup };
export type DocFile = { id: number; item_key: string; label: string; original_name: string; mime: string; size: number; uploaded_by: 'customer' | 'staff'; created_at: string };

export const DOC_MAX_BYTES = 10 * 1048576;
export const DOC_MAX_FILES = 40;
/** A payment screenshot: stored with the booking's private files, but not part of the guest's document checklist. */
export const PROOF_KEY = 'payment_proof';
const DOC_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

/** Private folder, next to the public upload folder (so it is outside the app folder too). Override with PRIVATE_DIR. */
export function privateRoot() {
  const set = process.env.PRIVATE_DIR ? path.resolve(process.cwd(), process.env.PRIVATE_DIR) : '';
  // A PRIVATE_DIR inside the app folder would be wiped by a redeploy, like uploads were: keep it next to the uploads then.
  if (set && !(set + path.sep).startsWith(process.cwd() + path.sep)) return set;
  return path.resolve(uploadRoot(), '..', 'private-documents');
}
function privatePath(rel: string) {
  const root = privateRoot();
  const full = path.resolve(root, rel);
  return full.startsWith(root + path.sep) ? full : null;
}

const keyOf = (label: string) => `d${crypto.createHash('sha1').update(label.trim().toLowerCase()).digest('hex').slice(0, 10)}`;

/** A checklist stored as JSON (the ERP repeater): [{label_bn, label_en, note_bn, note_en, required}] */
export function parseDocItems(json: unknown, prefix = ''): DocItem[] {
  let rows: unknown;
  try { rows = typeof json === 'string' ? JSON.parse(json || '[]') : json; } catch { return []; }
  if (!Array.isArray(rows)) return [];
  const out: DocItem[] = [];
  for (const r of rows as Record<string, unknown>[]) {
    const bn = String(r?.label_bn ?? '').trim().slice(0, 190), en = String(r?.label_en ?? '').trim().slice(0, 190);
    if ((!bn && !en) || isOff(r?.show)) continue;
    const group = groupOf(r?.for);
    const key = prefix + keyOf((group === 'all' ? '' : `${group}|`) + (en || bn));
    if (out.some((x) => x.key === key)) continue;
    out.push({ key, label_bn: bn || en, label_en: en || bn, note_bn: String(r?.note_bn ?? '').trim().slice(0, 300), note_en: String(r?.note_en ?? '').trim().slice(0, 300), required: !isOff(r?.required), group });
  }
  return out.slice(0, 40);
}

const TABLES: Record<string, string> = { tour: 'tours', event: 'events', visa: 'visas' };

/** The documents this booking needs: from the booked item, then the booking's own extras. */
export async function checklistFor(b: Booking): Promise<DocItem[]> {
  const table = TABLES[b.item_type as string];
  let fromItem: DocItem[] = [];
  if (table && (b.item_id || b.item_slug)) {
    const row = await queryOne<{ doc_items: string | null }>(`SELECT doc_items FROM ${table} WHERE ${b.item_id ? 'id' : 'slug'} = ?`, [b.item_id || b.item_slug]).catch(() => null);
    // A paper only some applicants need cannot hold the booking up: it stays optional, and says who it is for.
    fromItem = parseDocItems(row?.doc_items).map((d) => (d.group === 'all' ? d : { ...d, required: false, label_bn: `${d.label_bn} (${DOC_GROUP_LABEL[d.group].bn})`, label_en: `${d.label_en} (${DOC_GROUP_LABEL[d.group].en})` }));
  }
  const extra = parseDocItems(b.doc_items, 'x');
  return [...fromItem, ...extra.filter((x) => !fromItem.some((y) => y.label_en === x.label_en))];
}

export const listDocs = (bookingId: number) =>
  query<DocFile>('SELECT id, item_key, label, original_name, mime, size, uploaded_by, created_at FROM booking_documents WHERE booking_id = ? ORDER BY id', [bookingId]);

export class DocError extends Error { constructor(public code: string, public status = 422) { super(code); } }

/** Validate and store one file. `code` errors are dictionary keys shown to the customer. */
export async function saveDoc(b: Booking, file: File, itemKey: string, by: { staff?: number } = {}): Promise<number> {
  if (!(file instanceof File) || !file.size) throw new DocError('docChooseFile');
  if (file.size > DOC_MAX_BYTES) throw new DocError('docTooLarge', 413);
  const items = await checklistFor(b);
  const proof = itemKey === PROOF_KEY;
  const item = items.find((i) => i.key === itemKey);
  if (itemKey !== 'other' && !proof && !item) throw new DocError('docUnknownItem');
  const n = await queryOne<{ n: number }>('SELECT COUNT(*) AS n FROM booking_documents WHERE booking_id = ?', [b.id]);
  if (Number(n?.n) >= DOC_MAX_FILES) throw new DocError('docTooMany');
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniffType(buf);
  if (!type || !DOC_TYPES.includes(type.mime)) throw new DocError('docBadType', 415);
  const rel = `bookings/${b.id}/${Date.now().toString(36)}-${crypto.randomBytes(8).toString('hex')}${type.ext}`;
  const full = privatePath(rel);
  if (!full) throw new DocError('docSaveFailed', 500);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, buf, { flag: 'wx', mode: 0o600 });
  const label = item ? item.label_en || item.label_bn : proof ? 'Payment screenshot' : 'Other document';
  const name = file.name.replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 150) || `document${type.ext}`;
  let id = 0;
  try {
    id = (await execute('INSERT INTO booking_documents (booking_id, item_key, label, file_path, original_name, mime, size, uploaded_by, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [b.id, itemKey, label, rel, name, type.mime, buf.length, by.staff ? 'staff' : 'customer', by.staff || null])).insertId;
  } catch (e) { await unlink(full).catch(() => {}); throw e; }
  await execute('INSERT INTO booking_notes (booking_id, user_id, note) VALUES (?, ?, ?)',
    [b.id, by.staff || null, `${by.staff ? 'Staff' : 'Customer'} uploaded a document: ${label} (${name})`]).catch(() => {});
  return id;
}

export async function getDoc(bookingId: number, docId: number) {
  const d = await queryOne<DocFile & { file_path: string }>('SELECT * FROM booking_documents WHERE id = ? AND booking_id = ?', [docId, bookingId]);
  return d ? { ...d, full: privatePath(d.file_path) } : null;
}

export async function deleteDoc(bookingId: number, docId: number, opts: { customerOnly?: boolean; staff?: number } = {}) {
  const d = await getDoc(bookingId, docId);
  if (!d || (opts.customerOnly && (d.uploaded_by !== 'customer' || d.item_key === PROOF_KEY))) return false;
  await execute('DELETE FROM booking_documents WHERE id = ?', [d.id]);
  if (d.full) await unlink(d.full).catch(() => {});
  await execute('INSERT INTO booking_notes (booking_id, user_id, note) VALUES (?, ?, ?)',
    [bookingId, opts.staff || null, `${opts.staff ? 'Staff' : 'Customer'} removed a document: ${d.label} (${d.original_name})`]).catch(() => {});
  return true;
}

/** Remove every stored file of a booking (before the booking itself is deleted). */
export async function deleteAllDocs(bookingId: number) {
  const rows = await query<{ file_path: string }>('SELECT file_path FROM booking_documents WHERE booking_id = ?', [bookingId]);
  for (const r of rows) { const full = privatePath(r.file_path); if (full) await unlink(full).catch(() => {}); }
}
