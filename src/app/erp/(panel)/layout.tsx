import { AdminProvider } from '@/components/admin/AdminProvider';
import { mediaConfig } from '@/lib/server/media-config';
import { getSettings } from '@/lib/repos/content';
import { Sidebar, type IconKey } from '@/components/admin/Sidebar';
import { bookingScope, enquiryScope, requestScope } from '@/lib/server/scope';
import { PageHelp } from '@/components/admin/PageHelp';
import { can, mayOpen, requireUser } from '@/lib/server/auth';
import { query } from '@/lib/db';
import { OfficePing } from '@/components/admin/Attendance';
import { watchingLocation } from '@/lib/server/attendance';
import { BookingAlerts } from '@/components/admin/BookingAlerts';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  const head = can.headTeam(me);
  const [{ enq, msg, aic }] = await query<{ enq: number; msg: number; aic: number }>(
    `SELECT (SELECT COUNT(*) FROM enquiries e WHERE e.status = 'new' AND ${enquiryScope(me)}) AS enq, (SELECT COUNT(*) FROM contact_messages WHERE is_read = 0) AS msg, (SELECT COUNT(*) FROM ai_chats WHERE needs_human = 1) AS aic`,
  );
  // Tolerate a database where migration 005 has not been imported yet.
  const [{ bk, pay }] = await query<{ bk: number; pay: number }>(
    `SELECT (SELECT COUNT(*) FROM bookings b WHERE b.status = 'pending' AND b.awaiting_payment = 0 AND ${bookingScope(me)}) AS bk, (SELECT COUNT(*) FROM booking_payments p JOIN bookings b ON b.id = p.booking_id WHERE p.status = 'pending' AND ${bookingScope(me)}) AS pay`,
  ).catch(() => [{ bk: 0, pay: 0 }]);
  const [{ mem }] = await query<{ mem: number }>(
    "SELECT COUNT(*) AS mem FROM memories WHERE status = 'pending'",
  ).catch(() => [{ mem: 0 }]);
  const [{ tasks }] = await query<{ tasks: number }>(
    `SELECT COUNT(*) AS tasks FROM tasks WHERE (assigned_to = ? AND status IN ('todo','in_progress')) OR (status = 'review' AND ${head ? '1 = 1' : 'created_by = ?'})`, head ? [me.id] : [me.id, me.id],
  ).catch(() => [{ tasks: 0 }]);
  const onDuty = await watchingLocation(me.id);
  const [{ dream }] = await query<{ dream: number }>(`SELECT COUNT(*) AS dream FROM tour_requests r WHERE r.status = 'new' AND ${requestScope(me)}`).catch(() => [{ dream: 0 }]);
  const resets = can.manageUsers(me) ? (await query<{ n: number }>("SELECT COUNT(*) AS n FROM reset_requests r JOIN users u ON u.id = r.user_id AND u.is_active = 1 WHERE r.status = 'pending'").catch(() => [{ n: 0 }]))[0].n : 0;
  const I = (href: string, label: string, icon: IconKey, badge?: number) => ({ href, label, icon, badge });
  const all: { title: string; items: (ReturnType<typeof I> | false)[] }[] = [
    { title: 'Overview', items: [I('/erp', 'Dashboard', 'dashboard'), I('/erp/tasks', head ? 'Tasks' : 'My tasks', 'tasks', Number(tasks)), I(head ? '/erp/team' : `/erp/team/${me.id}`, head ? 'Team board' : 'My work & results', 'team'), I('/erp/attendance', 'Attendance', 'attendance'), I('/erp/sales', head ? 'Sales reports' : 'Daily report', 'sales')] },
    { title: 'Results', items: [I('/erp/performance', 'Team results', 'results'), I('/erp/reports', 'Money reports', 'reports'), I('/erp/analytics', 'Website visitors', 'analytics')] },
    { title: 'Reservations', items: [I('/erp/bookings', 'Bookings & invoices', 'bookings', Number(bk)), I('/erp/bookings/new', 'New booking', 'new-booking'), I('/erp/rooms', 'Rooms & photos', 'rooms'), I('/erp/availability', 'Room availability', 'availability'), I('/erp/payments', 'Payments', 'payments', Number(pay)), I('/erp/customers', 'Customers (CRM)', 'customers'), I('/erp/r/services', 'Services & food', 'services'), I('/erp/r/expenses', 'Expenses', 'expenses')] },
    { title: 'Dream tours', items: [I('/erp/custom-tours', 'Dream tour requests', 'dream', Number(dream)), I('/erp/plans', 'Tour plans & quotations', 'plans')] },
    { title: 'Customers', items: [I('/erp/enquiries', 'Enquiries', 'enquiries', Number(enq)), I('/erp/messages', 'Contact messages', 'messages', Number(msg)), I('/erp/assistant/chats', 'AI chats', 'ai-chats', Number(aic)), I('/erp/subscribers', 'Newsletter', 'subscribers')] },
    { title: 'Website', items: [I('/erp/cms', 'Website CMS', 'cms')] },
    { title: 'Travel content', items: [I('/erp/r/tours', 'Tour packages', 'tours'), I('/erp/r/events', 'Events', 'events'), I('/erp/r/destinations', 'Destinations', 'destinations'), I('/erp/r/visas', 'Visa services', 'visas'), I('/erp/r/resorts', 'Resorts', 'resorts'), I('/erp/r/houseboats', 'Houseboats', 'houseboats')] },
    { title: 'Blog & pages', items: [I('/erp/r/blog', 'Blog posts', 'blog'), I('/erp/r/blog-categories', 'Blog categories', 'blog-categories'), I('/erp/r/pages', 'Pages', 'pages')] },
    { title: 'Offers & memories', items: [I('/erp/r/offers', 'Offers & promo codes', 'offers'), I('/erp/memories', 'Memories & reviews', 'memories', Number(mem))] },
    { title: 'Homepage', items: [I('/erp/r/home-sections', 'Homepage builder', 'home-sections'), I('/erp/hero', 'Hero section', 'hero-slides'), I('/erp/r/testimonials', 'Reviews & testimonials', 'testimonials'), I('/erp/r/faqs', 'FAQ', 'faqs'), I('/erp/r/gallery', 'Gallery & reels', 'gallery'), I('/erp/media', 'Media library', 'media')] },
    { title: 'Site', items: [I('/erp/settings', 'Settings', 'settings'), I('/erp/customize', 'Customize', 'customize'), I('/erp/welcome', 'Logo animation & popup', 'welcome'), I('/erp/site-text', 'Website text', 'site-text'), I('/erp/payment-settings', 'Payment methods', 'payment-settings'), I('/erp/assistant', 'AI assistant', 'assistant'), I('/erp/r/menu', 'Menus', 'menu'), I('/erp/seo', 'SEO & go-live', 'seo'), I('/erp/r/page-seo', 'Page banners & SEO', 'page-seo'), I('/erp/r/redirects', 'Redirects', 'redirects')] },
    { title: 'System', items: [I('/erp/notifications', 'Notifications', 'notifications'), can.manageUsers(me) && I('/erp/users', 'Staff & permissions', 'users', Number(resets)), !can.manageUsers(me) && me.grants.length > 0 && I('/erp/access', 'Open sections', 'users'), I('/erp/logs', 'Activity log', 'logs'), can.backup(me) && I('/erp/backup', 'Backup & export', 'backup'), can.deleteBookings(me) && I('/erp/cleanup', 'Clear test data', 'cleanup'), I('/erp/account', 'My account', 'account')] },
  ];
  // Only what is open for this person; the pages and APIs check it again.
  const groups = all.map((g) => ({ title: g.title, items: g.items.filter((i): i is ReturnType<typeof I> => !!i && mayOpen(me, i.href)) })).filter((g) => g.items.length);
  const { id, name, email, role, csrf } = me;

  return (
    <AdminProvider me={{ id, name, email, role, csrf }} media={mediaConfig((await getSettings()).media)}>
      <Sidebar groups={groups} />
      <BookingAlerts bookings={can.manageBookings(me)} />
      <OfficePing active={onDuty} />
      <main id="main" className="min-h-dvh px-4 py-6 sm:px-6 lg:ml-64 lg:px-10 lg:py-8"><PageHelp />{children}</main>
    </AdminProvider>
  );
}
