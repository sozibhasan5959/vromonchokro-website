/** Where a team member is. Shared by server pages and the client status form. */
export const PRESENCE_OPTIONS: { v: string; l: string; tone: string }[] = [
  { v: 'office', l: 'In office', tone: 'bg-forest-100 text-forest-800' },
  { v: 'field', l: 'Field work', tone: 'bg-amber-100 text-amber-800' },
  { v: 'meeting', l: 'Client meeting', tone: 'bg-river-100 text-river-800' },
  { v: 'on_tour', l: 'On tour with guests', tone: 'bg-sky-100 text-sky-800' },
  { v: 'remote', l: 'Working remotely', tone: 'bg-violet-100 text-violet-800' },
  { v: 'leave', l: 'On leave', tone: 'bg-ink-100 text-ink-600' },
  { v: 'off', l: 'Off duty', tone: 'bg-ink-100 text-ink-500' },
];
export const presenceOf = (v?: string | null) => PRESENCE_OPTIONS.find((p) => p.v === v);
