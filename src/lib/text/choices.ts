import { AIR, GROUPS, MEALS, STAY, TRANSPORT, WISHES, type L2 } from '../dream';

/** The answers a guest can pick on the plan-trip form and in the PDF. The ERP keeps its own fixed names. */
const say = (m: Record<string, L2>, l: 'bn' | 'en') => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v[l]])) as Record<string, string>;
const all = (l: 'bn' | 'en') => ({ group: say(GROUPS, l), by: say(TRANSPORT, l), air: say(AIR, l), stay: say(STAY, l), meals: say(MEALS, l), wish: say(WISHES, l) });
export const CHOICE_TEXT = { bn: all('bn'), en: all('en') };
