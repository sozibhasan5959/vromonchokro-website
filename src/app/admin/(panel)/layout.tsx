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
    { title: 'Overview', items: [I('/admin', 'Dashboard', 'dashboard')] },
    { title: 'Customers', items: [I('/admin/enquiries', 'Bookings & enquiries', 'enquiries', Number(enq)), I('/admin/messages', 'Contact messages', 'messages', Number(msg)), I('/admin/subscribers', 'Newsletter', 'subscribers')] },
    can.manageContent(r) && { title: 'Travel content', items: [I('/admin/r/tours', 'Tour packages', 'tours'), I('/admin/r/events', 'Events', 'events'), I('/admin/r/destinations', 'Destinations', 'destinations'), I('/admin/r/visas', 'Visa services', 'visas'), I('/admin/r/resorts', 'Resorts', 'resorts'), I('/admin/r/houseboats', 'Houseboats', 'houseboats')] },
    can.manageContent(r) && { title: 'Blog & pages', items: [I('/admin/r/blog', 'Blog posts', 'blog'), I('/admin/r/blog-categories', 'Blog categories', 'blog-categories'), I('/admin/r/pages', 'Pages', 'pages')] },
    can.manageContent(r) && { title: 'Homepage', items: [I('/admin/r/home-sections', 'Homepage builder', 'home-sections'), I('/admin/r/hero-slides', 'Hero slides', 'hero-slides'), I('/admin/r/testimonials', 'Testimonials', 'testimonials'), I('/admin/r/faqs', 'FAQ', 'faqs'), I('/admin/r/gallery', 'Gallery & reels', 'gallery'), I('/admin/media', 'Media library', 'media')] },
    can.manageSettings(r) && { title: 'Site', items: [I('/admin/settings', 'Settings', 'settings'), I('/admin/r/menu', 'Menus', 'menu'), I('/admin/r/page-seo', 'Page SEO', 'page-seo'), I('/admin/r/redirects', 'Redirects', 'redirects')] },
    { title: 'Admin', items: [can.manageUsers(r) && I('/admin/users', 'Users & roles', 'users'), can.viewLogs(r) && I('/admin/logs', 'Activity log', 'logs'), can.backup(r) && I('/admin/backup', 'Backup & export', 'backup'), I('/admin/account', 'My account', 'account')].filter(Boolean) as ReturnType<typeof I>[] },
  ].filter(Boolean) as { title: string; items: ReturnType<typeof I>[] }[];

  return (
    <AdminProvider me={me}>
      <Sidebar groups={groups} />
      <main id="main" className="min-h-dvh px-4 py-6 sm:px-6 lg:ml-64 lg:px-10 lg:py-8">{children}</main>
    </AdminProvider>
  );
}
