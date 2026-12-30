import type { Locale } from './i18n';
import { SEARCH_TEXT } from './text/search';
import { PLAN_TEXT } from './text/plan';
import { CHOICE_TEXT } from './text/choices';

/**
 * Texts of the bigger website tools (search box, plan-trip form and its PDF), kept apart from the page dictionary.
 * Every line can be changed in ERP > Website CMS > Website text: overrides are stored in the same "ui_text" setting
 * under keys like "search.tabs.tour". Pure data, safe on both sides.
 */
type Tree = { readonly [k: string]: string | readonly string[] | Tree };
type Widen<T> = T extends string ? string : T extends readonly (infer U)[] ? Widen<U>[] : { [K in keyof T]: Widen<T[K]> };

const PARTS = { search: SEARCH_TEXT, plan: PLAN_TEXT, choice: CHOICE_TEXT } as const;
export type PartName = keyof typeof PARTS;
export type PartText<P extends PartName> = Widen<(typeof PARTS)[P]['en']>;

function flat(t: Tree | readonly string[], prefix: string, out: Record<string, string>) {
  for (const [k, v] of Object.entries(t)) {
    if (typeof v === 'string') out[`${prefix}.${k}`] = v; else flat(v as Tree, `${prefix}.${k}`, out);
  }
  return out;
}
const both = (l: Locale) => Object.entries(PARTS).reduce((o, [name, p]) => flat(p[l] as Tree, name, o), {} as Record<string, string>);
export const PART_LINES: Record<Locale, Record<string, string>> = { bn: both('bn'), en: both('en') };

export function partText<P extends PartName>(part: P, locale: Locale, overrides?: Partial<Record<string, string>> | null): PartText<P> {
  const walk = (t: unknown, prefix: string): unknown => {
    if (typeof t === 'string') { const o = overrides?.[prefix]; return o && o.trim() ? o : t; }
    if (Array.isArray(t)) return t.map((x, i) => walk(x, `${prefix}.${i}`));
    return Object.fromEntries(Object.entries(t as Tree).map(([k, v]) => [k, walk(v, `${prefix}.${k}`)]));
  };
  return walk(PARTS[part][locale], part) as PartText<P>;
}
