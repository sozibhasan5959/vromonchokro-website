// Which part of the website uses which interface text, read from the code: `node scripts/build-text-areas.mjs`.
// Writes src/lib/text/areas.ts for ERP > Website CMS. Keys it cannot place land in "Other texts" there, so nothing is lost.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const RULES = [
  ['header', /site\/Header\.tsx|site\/LogoWalker/], ['footer', /site\/Footer\.tsx|developer-credit/], ['support', /ContactStack|AssistantChat/], ['popup', /Popup|Welcome/],
  ['visa', /\/visa\/|VisaFee/], ['plan', /plan-trip|DreamForm|TripPaper|plan\/Plan/], ['contact', /\/contact\/|ContactForm/], ['reviews', /memories|Memor|Review|review-labels/],
  ['gallery', /gallery|Lightbox|VideoPlayer|ShareBar/], ['blog', /\/blog\/|Newsletter/], ['offers', /offers/], ['stays', /Stay|Houseboat|Room|Boat|PersonRates|PropertyPages|houseboats|resorts/],
  ['booking', /booking\/|\/book\/|BookingForm|BookingAside|EnquiryForm|QuestionForm|EnquiryToggle|track/], ['tours', /Tour|tours|events|offbeat|PackageView|ListingBar|destinations/],
  ['search', /SearchDock|\/search\//], ['home', /\[locale\]\/page\.tsx|HeroSlider|MovingRail/], ['tours', /site\/cards\.tsx/], ['header', /\[locale\]\/layout\.tsx/],
];
const files = [];
const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.tsx?$/.test(f.name)) files.push(p); } };
for (const d of ['src/components/site', 'src/components/booking', 'src/components/plan', 'src/app/[locale]', 'src/lib']) walk(path.join(root, d));

const src = fs.readFileSync(path.join(root, 'src/lib/dictionary.ts'), 'utf8');
const bn = src.slice(src.indexOf('const bn = {'), src.indexOf('export type Dict'));
const keys = [...new Set([...bn.matchAll(/(?:^|[\s,{])([a-zA-Z_]\w*): ?['"`]/g)].map((m) => m[1]))];
const text = files.filter((f) => !/dictionary\.ts$|text\/areas\.ts$/.test(f)).map((f) => ({ f: path.relative(root, f), s: fs.readFileSync(f, 'utf8') }));
const everywhere = (() => { const all = []; const go = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const q = path.join(d, f.name); if (f.isDirectory()) go(q); else if (/\.tsx?$/.test(f.name) && !/dictionary\.ts$|text\/areas\.ts$/.test(q)) all.push(fs.readFileSync(q, 'utf8')); } }; go(path.join(root, 'src')); return all.join('\n'); })();
const out = {};
for (const k of keys) {
  const score = {};
  for (const { f, s } of text) {
    if (!new RegExp(`\\b(?:t|dict|d)\\.${k}\\b|['"\`]${k}['"\`]`).test(s)) continue;
    const a = RULES.find(([, re]) => re.test(f))?.[0];
    if (a) score[a] = (score[a] || 0) + 1;
  }
  const names = Object.keys(score);
  // Used all over the site ("Close", "Name"): shared words. Otherwise the part that uses it most.
  // Not used by any page any more: the CMS leaves it out.
  if (!new RegExp(`\\.${k}\\b|['"\`]${k}['"\`]`).test(everywhere) && !/^(st|ps|py|pay|tk|month)_/.test(k)) { (out.unused ||= []).push(k); continue; }
  const area = /^(fab|ai[A-Z]|assist)/.test(k) ? 'support' : /^popup/.test(k) ? 'popup' : names.length > 3 ? 'common' : names.sort((a, b) => score[b] - score[a])[0] || (/^(st|ps|py|pay|trx|doc|stay|track|tk)[_A-Z]/.test(k) ? 'booking' : '');
  if (area) (out[area] ||= []).push(k);
}
fs.writeFileSync(path.join(root, 'src/lib/text/areas.ts'), `// Written by scripts/build-text-areas.mjs. Run it again after adding interface texts.\nexport const TEXT_AREAS: Record<string, string> = {\n${Object.entries(out).map(([a, ks]) => `  ${a}: '${ks.join(' ')}',`).join('\n')}\n};\n`);
console.log('Other texts:', keys.filter((k) => !Object.values(out).flat().includes(k)).join(' '));
console.log(Object.entries(out).map(([a, k]) => `${a} ${k.length}`).join(', '), `| not placed ${keys.length - Object.values(out).flat().length} of ${keys.length}`);
