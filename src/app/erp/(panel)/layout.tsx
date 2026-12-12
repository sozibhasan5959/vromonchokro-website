import { AdminProvider } from '@/components/admin/AdminProvider';
import { Sidebar, type IconKey } from '@/components/admin/Sidebar';
import { can, requireUser } from '@/lib/server/auth';
import { query } from '@/lib/db';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  const [{ enq, msg }] = await query<{ enq: number; msg: number }>(
    "SELECT (SELECT COUNT(*) FROM enquiries WHERE status = 'new') AS enq, (SELECT COUNT(*) FROM contact_messages WHERE is_read = 0) AS msg",
  );
  const r = me.role;
  const I = (href: string, label: string, icon: IconKey, badge?: number) => ({ href, label, icon, badge });
  const groups = [
    { title: 'Overview', items: [I('/erp', 'Dashboard', 'dashboard')] },
    { title: 'Customers', items: [I('/erp/enquiries', 'Bookings & enquiries', 'enquiries', Number(enq)), I('/erp/messages', 'Contact messages', 'messages', Number(msg)), I('/erp/subscribers', 'Newsletter', 'subscribers')] },
    can.manageContent(r) && { title: 'Travel content', items: [I('/erp/r/tours', 'Tour packages', 'tours'), I('/erp/r/events', 'Events', 'events'), I('/erp/r/destinations', 'Destinations', 'destinations'), I('/erp/r/visas', 'Visa services', 'visas'), I('/erp/r/resorts', 'Resorts', 'resorts'), I('/erp/r/houseboats', 'Houseboats', 'houseboats')] },
    can.manageContent(r) && { title: 'Blog & pages', items: [I('/erp/r/blog', 'Blog posts', 'blog'), I('/erp/r/blog-categories', 'Blog categories', 'blog-categories'), I('/erp/r/pages', 'Pages', 'pages')] },
    can.manageContent(r) && { title: 'Homepage', items: [I('/erp/r/home-sections', 'Homepage builder', 'home-sections'), I('/erp/r/hero-slides', 'Hero slides', 'hero-slides'), I('/erp/r/testimonials', 'Testimonials', 'testimonials'), I('/erp/r/faqs', 'FAQ', 'faqs'), I('/erp/r/gallery', 'Gallery & reels', 'gallery'), I('/erp/media', 'Media library', 'media')] },
    can.manageSettings(r) && { title: 'Site', items: [I('/erp/settings', 'Settings', 'settings'), I('/erp/r/menu', 'Menus', 'menu'), I('/erp/r/page-seo', 'Page SEO', 'page-seo'), I('/erp/r/redirects', 'Redirects', 'redirects')] },
    { title: 'System', items: [can.manageUsers(r) && I('/erp/users', 'Users & roles', 'users'), can.viewLogs(r) && I('/erp/logs', 'Activity log', 'logs'), can.backup(r) && I('/erp/backup', 'Backup & export', 'backup'), I('/erp/account', 'My account', 'account')].filter(Boolean) as ReturnType<typeof I>[] },
  ].filter(Boolean) as { title: string; items: ReturnType<typeof I>[] }[];

  return (
    <AdminProvider me={me}>
      <Sidebar groups={groups} />
      <main id="main" className="min-h-dvh px-4 py-6 sm:px-6 lg:ml-64 lg:px-10 lg:py-8">{children}</main>
    </AdminProvider>
  );
}
