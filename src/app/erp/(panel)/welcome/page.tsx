import { queryOne } from '@/lib/db';
import { getDict } from '@/lib/dictionary';
import { dhakaToday } from '@/lib/dates';
import { popupLabels, popupOffer, popupPackages } from '@/lib/popup-content';
import { getPopupOffer, getSettings, popupPicks } from '@/lib/repos/content';
import { can, requireUser } from '@/lib/server/auth';
import { welcomeConfig } from '@/lib/welcome';
import { WelcomeForm } from '@/components/admin/WelcomeForm';
import { PageTitle } from '@/components/admin/ui';

export const metadata = { title: 'Logo animation & popup' };

export default async function WelcomePage() {
  await requireUser(can.manageSettings);
  const [row, offer, picks, s] = await Promise.all([
    queryOne<{ setting_value: string }>("SELECT setting_value FROM settings WHERE setting_key = 'appearance'"),
    getPopupOffer(dhakaToday()), popupPicks().catch(() => []), getSettings(),
  ]);
  let raw: Record<string, unknown> = {};
  try { raw = JSON.parse(row?.setting_value || '{}'); } catch { /* defaults */ }
  const t = getDict('bn', s.ui_text?.bn);
  const logo = typeof raw.site_logo === 'string' && /^(\/uploads\/|https:\/\/)/.test(raw.site_logo) ? raw.site_logo : undefined;
  return (
    <>
      <PageTitle title="Logo animation & popup" sub="What a visitor sees first on the website. Changes work as soon as you save." />
      <WelcomeForm initial={welcomeConfig(raw)} logo={logo} labels={popupLabels(t)}
        offer={offer ? { id: Number(offer.id), ...popupOffer(offer, 'bn', t) } : null}
        picks={picks.length ? popupPackages(picks, 'bn', t) : null} />
    </>
  );
}
