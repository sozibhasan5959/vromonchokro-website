'use client';

import { useState } from 'react';
import { Plus, Trash2, Wand2 } from 'lucide-react';
import { inputCls, btn } from './ui';
import { cn } from '@/lib/cn';
import { discounted, parseRates, pricingOf, sharePrice, SHARE_KINDS, type Rate, type ShareKind } from '@/lib/room-pricing';

export type PricingRow = {
  pricing_mode?: string | null; person_rates?: string | null; discount_pct?: number | null; child_free_age?: number | null; child_reduced_age?: number | null;
  child_price?: string | null; allow_share?: number | null; share_price?: string | null; share_kinds?: string | null;
};

const KIND_LABEL: Record<ShareKind, string> = { male: 'Men only', female: 'Women only', mixed: 'Family / mixed' };
const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-IN')}`;
const Lbl = ({ children, hint }: { children: React.ReactNode; hint?: string }) => (
  <span className="mb-1 block text-xs font-semibold text-ink-700">{children}{hint ? <span className="ml-1 font-normal text-ink-400">{hint}</span> : null}</span>
);

/**
 * Room pricing in the ERP: price per room per night, or price per person by how many people share the room
 * (houseboats), with child prices, a discount and the shared-room option. Sends its values as normal form fields.
 */
export function RoomPricingEditor({ r, mode, onMode, maxGuests }: { r?: PricingRow; mode: 'room' | 'person'; onMode: (m: 'room' | 'person') => void; maxGuests: number }) {
  const [rates, setRates] = useState<{ g: string; p: string }[]>(() => {
    const v = parseRates(r?.person_rates);
    return v.length ? v.map((x) => ({ g: String(x.g), p: String(x.p) })) : [{ g: '2', p: '' }];
  });
  const [discount, setDiscount] = useState(String(r?.discount_pct || 0));
  const [share, setShare] = useState(!!r?.allow_share);
  const [shareP, setShareP] = useState(r?.share_price ? String(Number(r.share_price)) : '');
  const [kinds, setKinds] = useState<ShareKind[]>(() => (r?.share_kinds ? r.share_kinds.split(',') : SHARE_KINDS).filter((k): k is ShareKind => (SHARE_KINDS as string[]).includes(k)));
  const [free, setFree] = useState(r?.child_free_age ?? '' as number | '');
  const [reduced, setReduced] = useState(r?.child_reduced_age ?? '' as number | '');
  const [childP, setChildP] = useState(r?.child_price ? String(Number(r.child_price)) : '');

  const clean: Rate[] = parseRates(rates.map((x) => ({ g: Number(x.g), p: Number(x.p) })));
  const pr = pricingOf({
    pricing_mode: 'person', person_rates: clean, discount_pct: Number(discount) || 0, child_free_age: free, child_reduced_age: reduced,
    child_price: childP, allow_share: share ? 1 : 0, share_price: shareP, share_kinds: kinds.join(','), max_guests: maxGuests,
  });
  const fill = () => {
    const top = Math.max(2, Math.min(maxGuests || 8, 30));
    const old = new Map(rates.map((x) => [x.g, x.p]));
    setRates(Array.from({ length: top - 1 }, (_, i) => String(i + 2)).map((g) => ({ g, p: old.get(g) || '' })));
  };

  return (
    <div className="sm:col-span-12 rounded-lg border border-forest-200 bg-forest-50/40 p-3" data-testid="room-pricing">
      <div className="grid gap-3 sm:grid-cols-12">
        <label className="sm:col-span-6"><Lbl>How is this room priced?</Lbl>
          <select name="pricing_mode" className={inputCls} value={mode} onChange={(e) => onMode(e.target.value === 'person' ? 'person' : 'room')} data-testid="pricing-mode">
            <option value="room">Per room, per night (one price for the room)</option>
            <option value="person">Per person, by how many share the room (houseboat style)</option>
          </select>
        </label>
        {mode === 'person' ? (
          <label className="sm:col-span-2"><Lbl hint="off every price">Discount %</Lbl><input name="discount_pct" type="number" min={0} max={90} className={inputCls} value={discount} onChange={(e) => setDiscount(e.target.value)} data-testid="pricing-discount" /></label>
        ) : <input type="hidden" name="discount_pct" value="0" />}
      </div>

      {mode === 'person' ? (
        <>
          <input type="hidden" name="person_rates" value={JSON.stringify(clean)} />
          <div className="mt-3">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-ink-900">Price per person, per night</p>
              <button type="button" className={btn.ghost} onClick={fill} disabled={!maxGuests} title={maxGuests ? '' : 'Set Max guests first'}><Wand2 className="size-4" />Rows for 2 to {maxGuests || '…'} people</button>
            </div>
            <p className="mb-2 text-xs text-ink-500">Example: 8 people in the room pay 2,300 each, 2 people pay 3,800 each. Fewer people than your smallest row pay as that row (1 person in a &quot;2 people&quot; room pays for 2).</p>
            <table className="w-full max-w-xl text-sm" data-testid="rate-table">
              <thead><tr className="text-left text-xs text-ink-500"><th className="pb-1 font-semibold">People in the room</th><th className="pb-1 font-semibold">Price each (BDT)</th><th className="pb-1 text-right font-semibold">Room total</th><th /></tr></thead>
              <tbody>
                {rates.map((x, i) => {
                  const g = Number(x.g) || 0, p = Number(x.p) || 0;
                  return (
                    <tr key={i}>
                      <td className="py-1 pr-2"><input type="number" min={1} max={100} aria-label="People in the room" className={cn(inputCls, 'w-24')} value={x.g} onChange={(e) => setRates(rates.map((y, j) => (j === i ? { ...y, g: e.target.value } : y)))} data-testid="rate-g" /></td>
                      <td className="py-1 pr-2"><input type="number" min={0} step="1" aria-label="Price each" className={cn(inputCls, 'w-32')} value={x.p} onChange={(e) => setRates(rates.map((y, j) => (j === i ? { ...y, p: e.target.value } : y)))} data-testid="rate-p" /></td>
                      <td className="py-1 pr-2 text-right text-ink-700">{g && p ? tk(discounted(p, pr.discount) * g) : '–'}</td>
                      <td className="py-1"><button type="button" className="grid size-8 place-items-center rounded-full text-ink-400 hover:bg-ember-50 hover:text-ember-700" aria-label="Remove row" onClick={() => setRates(rates.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <button type="button" className={cn(btn.ghost, 'mt-1')} onClick={() => setRates([...rates, { g: String((clean[clean.length - 1]?.g || 1) + 1), p: '' }])} data-testid="rate-add"><Plus className="size-4" />Add a row</button>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-12">
            <p className="text-sm font-semibold text-ink-900 sm:col-span-12">Children</p>
            <label className="sm:col-span-3"><Lbl hint="years">Free up to age</Lbl><input name="child_free_age" type="number" min={0} max={17} className={inputCls} value={free} onChange={(e) => setFree(e.target.value === '' ? '' : Number(e.target.value))} placeholder="3" data-testid="child-free" /></label>
            <label className="sm:col-span-3"><Lbl hint="years">Child price up to age</Lbl><input name="child_reduced_age" type="number" min={0} max={17} className={inputCls} value={reduced} onChange={(e) => setReduced(e.target.value === '' ? '' : Number(e.target.value))} placeholder="7" data-testid="child-reduced" /></label>
            <label className="sm:col-span-3"><Lbl hint="per night">Child price (BDT)</Lbl><input name="child_price" type="number" min={0} className={inputCls} value={childP} onChange={(e) => setChildP(e.target.value)} placeholder="1000" data-testid="child-price" /></label>
            <p className="self-end text-xs text-ink-500 sm:col-span-3">Older children pay the adult price. Empty = every child pays as an adult.</p>
          </div>

          <div className="mt-3 rounded-lg border border-ink-100 bg-white p-3">
            <label className="flex items-start gap-2 text-sm font-semibold text-ink-900">
              <input type="checkbox" name="allow_share" value="1" checked={share} onChange={(e) => setShare(e.target.checked)} className="mt-0.5 size-4" data-testid="share-toggle" />
              <span>Shared room: one person or a small party can join a group in this room<span className="block text-xs font-normal text-ink-500">They pick the group type; the website puts them in a room of that type with free beds (up to Max guests), or opens a new one.</span></span>
            </label>
            {share ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-12">
                <label className="sm:col-span-4"><Lbl hint="per person, per night">Seat price (BDT)</Lbl><input name="share_price" type="number" min={0} className={inputCls} value={shareP} onChange={(e) => setShareP(e.target.value)} placeholder={clean.length ? `Full-group price ${clean[clean.length - 1].p}` : ''} data-testid="share-price" /></label>
                <div className="sm:col-span-8"><Lbl>Group types guests can pick</Lbl>
                  <input type="hidden" name="share_kinds" value={kinds.join(',')} />
                  <div className="flex flex-wrap gap-3 pt-1">
                    {SHARE_KINDS.map((k) => (
                      <label key={k} className="inline-flex items-center gap-1.5 text-sm"><input type="checkbox" checked={kinds.includes(k)} onChange={(e) => setKinds(e.target.checked ? [...kinds, k] : kinds.filter((x) => x !== k))} className="size-4" />{KIND_LABEL[k]}</label>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <div className="mt-3 rounded-lg bg-white p-3 text-sm text-ink-800 ring-1 ring-forest-100" data-testid="pricing-preview">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-500">Guests will see</p>
            {pr.rates.length ? (
              <ul className="space-y-0.5">
                {[...pr.rates].reverse().map((x, i) => (
                  <li key={x.g}>{x.g} people: <b>{tk(discounted(x.p, pr.discount))}</b> each{pr.discount ? <s className="ml-1 text-ink-400">{tk(x.p)}</s> : null}{i === 0 ? ' · full group' : ''}</li>
                ))}
              </ul>
            ) : <p className="text-ember-700">Add at least one row with a price.</p>}
            {pr.childReduced !== null && pr.childPrice !== null ? <p className="mt-1">Children: up to {pr.childFree ?? 0} years free, up to {pr.childReduced} years {tk(pr.childPrice)}, older pay as adults.</p> : null}
            {pr.share ? <p className="mt-1">Shared room: {tk(sharePrice(pr))} per person ({pr.shareKinds.map((k) => KIND_LABEL[k]).join(', ')}).</p> : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
