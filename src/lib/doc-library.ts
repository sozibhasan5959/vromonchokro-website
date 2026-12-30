/**
 * Papers a visa or tour file usually needs, ready to switch on in the ERP (eye button), and helpers for the checklist
 * stored in `doc_items`: [{label_bn, label_en, note_bn, note_en, required: yes|no, for: group, show: yes|no}].
 */
export type DocRow = { label_bn: string; label_en: string; note_bn?: string; note_en?: string; required?: string; for?: string; show?: string };
export const DOC_GROUPS = ['all', 'job', 'business', 'student', 'child', 'family', 'other'] as const;
export type DocGroup = (typeof DOC_GROUPS)[number];
export const DOC_GROUP_LABEL: Record<DocGroup, { bn: string; en: string }> = {
  all: { bn: 'সবার জন্য', en: 'Everyone' }, job: { bn: 'চাকরিজীবী', en: 'Job holders' }, business: { bn: 'ব্যবসায়ী', en: 'Business people' }, student: { bn: 'শিক্ষার্থী', en: 'Students' },
  child: { bn: 'শিশু', en: 'Children' }, family: { bn: 'পরিবারসহ', en: 'With family' }, other: { bn: 'অন্যান্য', en: 'Other cases' },
};
export const groupOf = (v: unknown): DocGroup => (DOC_GROUPS as readonly string[]).includes(String(v)) ? (v as DocGroup) : 'all';
export const isOff = (v: unknown) => /^(no|না|optional|ঐচ্ছিক|0|false)$/i.test(String(v ?? '').trim());

const d = (group: DocGroup, label_en: string, label_bn: string, note_en = '', note_bn = '', required = 'yes'): DocRow => ({ label_bn, label_en, note_bn, note_en, required, for: group, show: 'yes' });
export const DOC_LIBRARY: DocRow[] = [
  d('all', 'Passport', 'পাসপোর্ট', 'Clear scan of the information page', 'তথ্যের পাতার পরিষ্কার স্ক্যান'),
  d('all', 'Old passports', 'পুরোনো পাসপোর্ট', '', '', 'no'),
  d('all', 'Passport-size photo', 'পাসপোর্ট সাইজ ছবি', 'Recent photo, white background', 'সাম্প্রতিক ছবি, সাদা ব্যাকগ্রাউন্ড'),
  d('all', 'National ID card (NID)', 'জাতীয় পরিচয়পত্র (NID)'),
  d('all', 'Birth certificate', 'জন্ম নিবন্ধন সনদ', '', '', 'no'),
  d('all', 'Completed visa application form', 'পূরণ করা ভিসা আবেদন ফর্ম'),
  d('all', 'Bank statement', 'ব্যাংক স্টেটমেন্ট'),
  d('all', 'Bank solvency certificate', 'ব্যাংক সলভেন্সি সার্টিফিকেট'),
  d('all', 'Income tax certificate (TIN / return)', 'আয়কর সনদ (TIN / রিটার্ন)', '', '', 'no'),
  d('all', 'Previous visa copies', 'আগের ভিসার কপি', '', '', 'no'),
  d('all', 'Air ticket booking', 'এয়ার টিকেট বুকিং'),
  d('all', 'Hotel booking', 'হোটেল বুকিং'),
  d('all', 'Travel plan', 'ভ্রমণ পরিকল্পনা', '', '', 'no'),
  d('all', 'Travel insurance', 'ট্রাভেল ইনস্যুরেন্স', '', '', 'no'),
  d('all', 'Covering letter', 'কভারিং লেটার', '', '', 'no'),
  d('all', 'Invitation letter', 'ইনভাইটেশন লেটার', '', '', 'no'),
  d('all', 'Police clearance certificate', 'পুলিশ ক্লিয়ারেন্স সার্টিফিকেট', '', '', 'no'),
  d('all', 'Vaccination certificate', 'টিকা সনদ', '', '', 'no'),
  d('all', 'Utility bill copy', 'ইউটিলিটি বিলের কপি', '', '', 'no'),
  d('job', 'No objection certificate (NOC / GO)', 'অনাপত্তিপত্র (NOC / GO)'),
  d('job', 'Salary certificate or pay slip', 'বেতনের সনদ বা পে-স্লিপ'),
  d('job', 'Office ID card', 'অফিস আইডি কার্ড'),
  d('job', 'Visiting card', 'ভিজিটিং কার্ড'),
  d('business', 'Trade licence (notarised, in English)', 'ট্রেড লাইসেন্স (নোটারি করা, ইংরেজিতে)'),
  d('business', 'Company pad (letterhead)', 'কোম্পানির প্যাড'),
  d('business', 'Company bank statement', 'কোম্পানির ব্যাংক স্টেটমেন্ট', '', '', 'no'),
  d('business', 'Memorandum / partnership deed', 'মেমোরেন্ডাম / পার্টনারশিপ ডিড', '', '', 'no'),
  d('business', 'Visiting card', 'ভিজিটিং কার্ড'),
  d('student', 'Student ID card', 'স্টুডেন্ট আইডি কার্ড'),
  d('student', 'Certificate or leave letter from the school', 'শিক্ষাপ্রতিষ্ঠানের প্রত্যয়ন বা ছুটির চিঠি'),
  d('child', "Child's birth certificate", 'শিশুর জন্ম নিবন্ধন'),
  d('child', "Parents' consent letter", 'মা-বাবার সম্মতিপত্র'),
  d('child', "Parents' passport copies", 'মা-বাবার পাসপোর্টের কপি'),
  d('family', 'Marriage certificate', 'বিয়ের সনদ'),
  d('other', "Sponsor's papers", 'স্পন্সরের কাগজপত্র', '', '', 'no'),
  d('other', 'Retirement papers', 'অবসরের কাগজপত্র', '', '', 'no'),
];
export const sameDoc = (a: DocRow, b: DocRow) => groupOf(a.for) === groupOf(b.for) && (a.label_en || a.label_bn).trim().toLowerCase() === (b.label_en || b.label_bn).trim().toLowerCase();

const GROUP_WORD: [DocGroup, RegExp][] = [['job', /job|employ|service holder|চাকরি/i], ['business', /business|ব্যবসা/i], ['student', /student|ছাত্র|শিক্ষার্থী/i], ['child', /child|minor|kids|শিশু|বাচ্চা/i], ['family', /family|spouse|পরিবার/i], ['other', /retired|others?\b|অন্যান্য/i]];
type Line = { text: string; group: DocGroup };
/** The written list (HTML or plain lines) as single papers; a line like "For job holders:" starts a group. */
function readLines(html: string): Line[] {
  const text = html.replace(/<\/(li|p|h\d|div)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"');
  const out: Line[] = []; let group: DocGroup = 'all';
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    const head = line.length < 45 && (/[:：]$/.test(line) || /^for\b|(দের|র) জন্য$/i.test(line)) ? GROUP_WORD.find(([, re]) => re.test(line)) : undefined;
    if (head) { group = head[0]; continue; }
    // Under a group heading several papers often share one line.
    const pieces = group === 'all' ? [line] : line.split(/,(?![^(]*\))/);
    for (const p of pieces) { const t = p.trim().replace(/^\((.+)\)$/, '$1').replace(/[.;,]+$/, ''); if (t.length > 1) out.push({ text: t.slice(0, 190), group }); }
  }
  return out.slice(0, 30);
}
export function docsFromText(bn: string, en: string): DocRow[] {
  const a = readLines(bn || ''), b = readLines(en || '');
  const row = (l: Line, x: Partial<DocRow>): DocRow => ({ label_bn: '', label_en: '', note_bn: '', note_en: '', required: 'yes', for: l.group, show: 'yes', ...x });
  if (a.length && a.length === b.length) return b.map((l, i) => row(l, { label_en: l.text, label_bn: a[i].text }));
  return a.length ? a.map((l) => row(l, { label_bn: l.text })) : b.map((l) => row(l, { label_en: l.text }));
}
