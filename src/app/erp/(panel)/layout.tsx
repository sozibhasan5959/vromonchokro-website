import { AdminProvider } from '@/components/admin/AdminProvider';
import { mediaConfig } from '@/lib/server/media-config';
import { getSettings } from '@/lib/repos/content';
import { Sidebar, type IconKey } from '@/components/admin/Sidebar';
import { can, requireUser } from '@/lib/server/auth';
import { query } from '@/lib/db';
import { OfficePing } from '@/components/admin/Attendance';
import { watchingLocation } from '@/lib/server/attendance';
import { BookingAlerts } from '@/components/admin/BookingAlerts';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  const [{ enq, msg, aic }] = await query<{ enq: number; msg: number; aic: number }>(
    "SELECT (SELECT COUNT(*) FROM enquiries WHERE status = 'new') AS enq, (SELECT COUNT(*) FROM contact_messages WHERE is_read = 0) AS msg, (SELECT COUNT(*) FROM ai_chats WHERE needs_human = 1) AS aic",
  );
  // Tolerate a database where migration 005 has not been imported yet.
  const [{ bk, pay }] = await query<{ bk: number; pay: number }>(
    "SELECT (SELECT COUNT(*) FROM bookings WHERE status = 'pending' AND awaiting_payment = 0) AS bk, (SELECT COUNT(*) FROM booking_payments WHERE status = 'pending') AS pay",
  ).catch(() => [{ bk: 0, pay: 0 }]);
  const [{ mem }] = await query<{ mem: number }>(
    "SELECT COUNT(*) AS mem FROM memories WHERE status = 'pending'",
  ).catch(() => [{ mem: 0 }]);
  const [{ tasks }] = await query<{ tasks: number }>(
    "SELECT COUNT(*) AS tasks FROM tasks WHERE assigned_to = ? AND status IN ('todo','in_progress')", [me.id],
  ).catch(() => [{ tasks: 0 }]);
  const onDuty = await watchingLocation(me.id);
  const r = me.role;
  const I = (href: string, label: string, icon: IconKey, badge?: number) => ({ href, label, icon, badge });
  const groups = [
    { title: 'Overview', items: [I('/erp', 'Dashboard', 'dashboard'), I('/erp/tasks', 'My tasks', 'tasks', Number(tasks)), I('/erp/team', 'Team board', 'team'), I('/erp/attendance', 'Attendance', 'attendance'), I('/erp/sales', 'Sales reports', 'sales')] },
    can.manageBookings(r) && { title: 'Reservations', items: [I('/erp/bookings', 'Bookings & invoices', 'bookings', Number(bk)), I('/erp/bookings/new', 'New booking', 'new-booking'), !can.manageContent(r) && I('/erp/rooms', 'Rooms & photos', 'rooms'), I('/erp/availability', 'Room availability', 'availability'), I('/erp/payments', 'Payments', 'payments', Number(pay)), I('/erp/customers', 'Customers (CRM)', 'customers'), can.verifyPayments(r) && I('/erp/r/services', 'Services & food', 'services'), can.verifyPayments(r) && I('/erp/r/expenses', 'Expenses', 'expenses'), can.verifyPayments(r) && I('/erp/reports', 'Reports', 'reports')].filter(Boolean) as ReturnType<typeof I>[] },
    can.manageEnquiries(r) && { title: 'Customers', items: [I('/erp/enquiries', 'Enquiries', 'enquiries', Number(enq)), I('/erp/messages', 'Contact messages', 'messages', Number(msg)), I('/erp/assistant/chats', 'AI chats', 'ai-chats', Number(aic)), I('/erp/subscribers', 'Newsletter', 'subscribers')] },
    can.manageContent(r) && { title: 'Travel content', items: [I('/erp/r/tours', 'Tour packages', 'tours'), I('/erp/r/events', 'Events', 'events'), I('/erp/r/destinations', 'Destinations', 'destinations'), I('/erp/r/visas', 'Visa services', 'visas'), I('/erp/r/resorts', 'Resorts', 'resorts'), I('/erp/r/houseboats', 'Houseboats', 'houseboats'), I('/erp/rooms', 'Rooms & photos', 'rooms')] },
    can.manageContent(r) && { title: 'Blog & pages', items: [I('/erp/r/blog', 'Blog posts', 'blog'), I('/erp/r/blog-categories', 'Blog categories', 'blog-categories'), I('/erp/r/pages', 'Pages', 'pages')] },
    can.manageContent(r) && { title: 'Offers & memories', items: [I('/erp/r/offers', 'Offers & promo codes', 'offers'), I('/erp/memories', 'Guest memories', 'memories', Number(mem))] },
    can.manageContent(r) && { title: 'Homepage', items: [I('/erp/r/home-sections', 'Homepage builder', 'home-sections'), I('/erp/hero', 'Hero section', 'hero-slides'), I('/erp/r/testimonials', 'Reviews & testimonials', 'testimonials'), I('/erp/r/faqs', 'FAQ', 'faqs'), I('/erp/r/gallery', 'Gallery & reels', 'gallery'), I('/erp/media', 'Media library', 'media')] },
    can.manageSettings(r) && { title: 'Site', items: [I('/erp/settings', 'Settings', 'settings'), I('/erp/customize', 'Customize', 'customize'), I('/erp/site-text', 'Website text', 'site-text'), can.managePaymentSettings(r) && I('/erp/payment-settings', 'Payment methods', 'payment-settings'), I('/erp/assistant', 'AI assistant', 'assistant'), I('/erp/r/menu', 'Menus', 'menu'), I('/erp/seo', 'SEO & go-live', 'seo'), I('/erp/r/page-seo', 'Page banners & SEO', 'page-seo'), I('/erp/r/redirects', 'Redirects', 'redirects')].filter(Boolean) as ReturnType<typeof I>[] },
    { title: 'System', items: [I('/erp/notifications', 'Notifications', 'notifications'), can.manageUsers(r) && I('/erp/users', 'Staff & roles', 'users'), can.viewLogs(r) && I('/erp/logs', 'Activity log', 'logs'), can.backup(r) && I('/erp/backup', 'Backup & export', 'backup'), I('/erp/account', 'My account', 'account')].filter(Boolean) as ReturnType<typeof I>[] },
  ].filter(Boolean) as { title: string; items: ReturnType<typeof I>[] }[];

  return (
    <AdminProvider me={me} media={mediaConfig((await getSettings()).media)}>
      <Sidebar groups={groups} />
      <BookingAlerts bookings={can.manageBookings(r)} />
      <OfficePing active={onDuty} />
      <main id="main" className="min-h-dvh px-4 py-6 sm:px-6 lg:ml-64 lg:px-10 lg:py-8">{children}</main>
    </AdminProvider>
  );
}
