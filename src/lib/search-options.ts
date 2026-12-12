import { pick, type Locale } from '@/lib/i18n';
import type { Row } from '@/lib/repos/content';
import type { SearchOptions } from '@/components/site/SearchDock';

const uniq = (xs: (string | null | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x && !!x.trim()))];

/** Autocomplete suggestions for each search tab, built from published content only. */
export function searchOptions(dests: Row[], visas: Row[], props: Row[], locale: Locale): SearchOptions {
  const destNames = uniq(dests.map((d) => pick(d, 'name', locale)));
  const byType = (t: string) => uniq(props.filter((p) => p.type === t).flatMap((p) => [pick(p, 'location', locale), pick(p, 'name', locale)]));
  return {
    tour: destNames,
    event: destNames,
    houseboat: byType('houseboat'),
    resort: byType('resort'),
    visa: uniq(visas.map((v) => pick(v, 'country', locale))),
  };
}
