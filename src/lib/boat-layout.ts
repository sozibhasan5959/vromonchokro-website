/**
 * Houseboat layout: the decks set in the ERP and where each cabin sits on them (deck, side of the walkway, row).
 * Shared by the website and the ERP. Cabins with no place set fill rows left, right, left, right in their order.
 */
export type Deck = { name_bn: string; name_en: string; note_bn: string; note_en: string; front_bn: string; front_en: string; back_bn: string; back_en: string };
export type Placed = { deck?: string | null; side?: string | null; row_no?: number | null };
export type LayoutRow<R> = { row: number; left: R[]; right: R[]; center: R[] };
export type DeckLayout<R> = { deck: Deck; rooms: R[]; rows: LayoutRow<R>[] };

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function parseDecks(raw: unknown): Deck[] {
  let v: unknown = raw;
  if (typeof raw === 'string') { try { v = JSON.parse(raw || '[]'); } catch { v = []; } }
  if (!Array.isArray(v)) return [];
  return v.map((d: Record<string, unknown>) => ({
    name_bn: str(d?.name_bn), name_en: str(d?.name_en), note_bn: str(d?.note_bn), note_en: str(d?.note_en),
    front_bn: str(d?.front_bn), front_en: str(d?.front_en), back_bn: str(d?.back_bn), back_en: str(d?.back_en),
  })).filter((d) => d.name_bn || d.name_en).slice(0, 8);
}

/** Deck names as staff type them on a cabin (English name, else Bangla). */
export const deckNames = (raw: unknown) => parseDecks(raw).map((d) => d.name_en || d.name_bn);

const norm = (x: string | null | undefined) => (x || '').trim().toLowerCase();
const isDeck = (d: Deck, name: string | null | undefined) => !!norm(name) && (norm(d.name_en) === norm(name) || norm(d.name_bn) === norm(name));

/** Rows of one deck: cabins with a row number keep it; the rest fill new rows after them. */
export function rowsOf<R extends Placed>(rooms: R[]): LayoutRow<R>[] {
  const rows = new Map<number, LayoutRow<R>>();
  const at = (n: number) => { let r = rows.get(n); if (!r) { r = { row: n, left: [], right: [], center: [] }; rows.set(n, r); } return r; };
  const side = (s: string | null | undefined) => (s === 'left' || s === 'right' || s === 'center' ? s : null);
  for (const r of rooms) {
    if (!r.row_no) continue;
    const row = at(r.row_no);
    const s = side(r.side) || (row.left.length <= row.right.length ? 'left' : 'right');
    row[s].push(r);
  }
  let cur = Math.max(0, ...rows.keys()) + 1;
  for (const r of rooms) {
    if (r.row_no) continue;
    const s = side(r.side);
    let row = at(cur);
    if (s === 'center') {
      if (row.left.length || row.right.length || row.center.length) row = at(++cur);
      row.center.push(r); cur++;
      continue;
    }
    if (row.center.length) row = at(++cur);
    const want = s || (row.left.length ? 'right' : 'left');
    if (row[want].length) { row = at(++cur); }
    row[want].push(r);
    if (row.left.length && row.right.length) cur++;
  }
  return [...rows.values()].filter((r) => r.left.length || r.right.length || r.center.length).sort((a, b) => a.row - b.row);
}

/** Every deck with its cabins and rows. Cabins on no known deck go on the first one; with no decks set there is one deck. */
export function layoutOf<R extends Placed>(decksRaw: unknown, rooms: R[], fallbackName: { bn: string; en: string }): DeckLayout<R>[] {
  let decks = parseDecks(decksRaw);
  if (!decks.length) {
    // No decks in the ERP: use the deck names typed on the cabins, else one deck.
    const names = [...new Set(rooms.map((r) => (r.deck || '').trim()).filter(Boolean))];
    decks = (names.length ? names : [fallbackName.en]).map((n) => ({ name_bn: names.length ? n : fallbackName.bn, name_en: n, note_bn: '', note_en: '', front_bn: '', front_en: '', back_bn: '', back_en: '' }));
  }
  const out = decks.map((deck) => ({ deck, rooms: [] as R[], rows: [] as LayoutRow<R>[] }));
  for (const r of rooms) (out.find((x) => isDeck(x.deck, r.deck)) || out[0]).rooms.push(r);
  for (const d of out) d.rows = rowsOf(d.rooms);
  return out.filter((d, i) => d.rooms.length || i === 0);
}
