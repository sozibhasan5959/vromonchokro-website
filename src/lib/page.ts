import 'server-only';
import { notFound } from 'next/navigation';
import { getDict } from './dictionary';
import { isLocale, type Locale } from './i18n';
import { getSettings } from './repos/content';

export type LocaleParams = Promise<{ locale: string }>;

export async function ctx(params: Promise<{ locale: string }>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const settings = await getSettings();
  return { locale: locale as Locale, t: getDict(locale as Locale, settings.ui_text?.[locale as Locale]), settings };
}

export function firstParam(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}
