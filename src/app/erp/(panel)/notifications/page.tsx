import { can, requireUser } from '@/lib/server/auth';
import { DeviceNotifications, TelegramSetup } from '@/components/admin/NotificationsSetup';
import { PageTitle } from '@/components/admin/ui';
import { botIdOf, botToken, notifySettings } from '@/lib/server/telegram';
import { subCount } from '@/lib/server/web-push';
import { encryptionReady } from '@/lib/server/secret-box';

export const metadata = { title: 'Notifications' };

export default async function NotificationsPage() {
  const me = await requireUser(can.manageBookings);
  const admin = can.manageSettings(me.role);
  const token = admin ? await botToken() : null;
  const tg = admin ? { ...(await notifySettings()), has_token: !!token, bot_id: botIdOf(token), encryption: encryptionReady() } : null;
  return (
    <>
      <PageTitle title="Notifications" sub="New bookings: a chime and popup in the ERP, a notification on your phone, and a Telegram message." />
      <div className="space-y-6">
        <DeviceNotifications devices={await subCount(me.id)} />
        {tg ? <TelegramSetup initial={tg} /> : <p className="text-sm text-ink-500">Telegram messages are set up by an admin.</p>}
      </div>
    </>
  );
}
