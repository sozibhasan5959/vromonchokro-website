// ERP sections: what each part of the ERP is called, which addresses belong to it, and which roles get it when the
// super admin has not picked sections for a person. Plain data, safe to import on both sides.
// Adding a page or API? Put its address here, otherwise people with hand-picked sections cannot open it.

export type RoleKey = 'super_admin' | 'admin' | 'editor' | 'support' | 'reservations' | 'accounts';
export type Section = {
  key: string; label: string; group: string; hint?: string;
  /** Roles that have it by default (the super admin always has everything). */
  roles: RoleKey[];
  /** Addresses under /erp and /api/erp. A path can belong to several sections: any one of them opens it. */
  paths: string[];
};

const ALL: RoleKey[] = ['admin', 'editor', 'support', 'reservations', 'accounts'];
const DESK: RoleKey[] = ['admin', 'support', 'reservations', 'accounts'];
const CUSTOMER: RoleKey[] = ['admin', 'editor', 'support', 'reservations'];
const CONTENT: RoleKey[] = ['admin', 'editor'];
const MONEY: RoleKey[] = ['admin', 'accounts'];
const ADMIN: RoleKey[] = ['admin'];

const BOOKING_PATHS = ['/erp/bookings', '/api/erp/bookings', '/api/erp/bookings/*/documents/*', '/api/erp/payments/*/proof', '/api/erp/enquiries/*/convert'];
const r = (...keys: string[]) => keys.flatMap((k) => [`/erp/r/${k}`, `/api/erp/r/${k}`]);

export const SECTIONS: Section[] = [
  { key: 'bookings', group: 'Reservations', label: 'Bookings & invoices', hint: 'See bookings, add notes, enter payments', roles: DESK, paths: BOOKING_PATHS },
  { key: 'bookings_edit', group: 'Reservations', label: 'Change bookings', hint: 'Prices, dates, confirm and cancel', roles: ['admin', 'reservations'], paths: BOOKING_PATHS },
  { key: 'payments_view', group: 'Reservations', label: 'Payments list', hint: 'See payments, not verify them', roles: DESK, paths: ['/erp/payments', '/api/erp/payments/*/proof', '/api/erp/bookings/*/documents/*'] },
  { key: 'payments', group: 'Reservations', label: 'Verify payments', hint: 'Check, verify, reject, refund', roles: MONEY, paths: ['/erp/payments', '/api/erp/payments', '/api/erp/payments/*/proof', '/api/erp/bookings/*/documents/*'] },
  { key: 'custom_tours', group: 'Reservations', label: 'Dream tours & tour plans', hint: 'Custom tour requests, quotations, PDF', roles: ['admin', 'support', 'reservations'], paths: ['/erp/custom-tours', '/api/erp/custom-tours', '/erp/plans', '/api/erp/plans'] },
  { key: 'availability', group: 'Reservations', label: 'Room availability', roles: DESK, paths: ['/erp/availability', '/api/erp/availability'] },
  { key: 'rooms', group: 'Reservations', label: 'Rooms, photos & prices', roles: ['admin', 'editor', 'reservations'], paths: ['/erp/rooms', '/api/erp/availability'] },
  { key: 'customers', group: 'Reservations', label: 'Customers (CRM)', roles: DESK, paths: ['/erp/customers'] },
  { key: 'services', group: 'Reservations', label: 'Services & food', roles: MONEY, paths: r('services') },
  { key: 'expenses', group: 'Reservations', label: 'Expenses', roles: MONEY, paths: r('expenses') },
  { key: 'reports', group: 'Reservations', label: 'Reports', roles: MONEY, paths: ['/erp/reports'] },

  { key: 'analytics', group: 'Reservations', label: 'Website visitors', hint: 'Live visitors, pages, IP addresses', roles: [], paths: ['/erp/analytics', '/api/erp/analytics'] },

  { key: 'enquiries', group: 'Customers', label: 'Enquiries', roles: CUSTOMER, paths: ['/erp/enquiries', '/api/erp/enquiries'] },
  { key: 'messages', group: 'Customers', label: 'Contact messages', roles: CUSTOMER, paths: ['/erp/messages', '/api/erp/messages'] },
  { key: 'ai_chats', group: 'Customers', label: 'AI chats', roles: CUSTOMER, paths: ['/erp/assistant/chats', '/api/erp/assistant/chats'] },
  { key: 'subscribers', group: 'Customers', label: 'Newsletter', roles: CUSTOMER, paths: ['/erp/subscribers', '/api/erp/subscribers'] },

  { key: 'tours', group: 'Website content', label: 'Tour packages', roles: CONTENT, paths: r('tours') },
  { key: 'events', group: 'Website content', label: 'Events', roles: CONTENT, paths: r('events') },
  { key: 'destinations', group: 'Website content', label: 'Destinations', roles: CONTENT, paths: r('destinations') },
  { key: 'visas', group: 'Website content', label: 'Visa services', roles: CONTENT, paths: r('visas') },
  { key: 'resorts', group: 'Website content', label: 'Resorts', roles: CONTENT, paths: r('resorts') },
  { key: 'houseboats', group: 'Website content', label: 'Houseboats', roles: CONTENT, paths: r('houseboats') },
  { key: 'offers', group: 'Website content', label: 'Offers & promo codes', roles: CONTENT, paths: r('offers') },
  { key: 'memories', group: 'Website content', label: 'Guest memories & reviews', roles: CONTENT, paths: ['/erp/memories', '/api/erp/memories'] },
  { key: 'blog', group: 'Website content', label: 'Blog', roles: CONTENT, paths: r('blog', 'blog-categories') },
  { key: 'pages', group: 'Website content', label: 'Pages & FAQ', roles: CONTENT, paths: r('pages', 'faqs') },
  { key: 'homepage', group: 'Website content', label: 'Homepage & hero', roles: CONTENT, paths: [...r('home-sections', 'hero-slides', 'testimonials'), '/erp/hero', '/api/erp/hero'] },
  { key: 'gallery', group: 'Website content', label: 'Gallery & media library', roles: CONTENT, paths: [...r('gallery'), '/erp/media'] },

  { key: 'settings', group: 'Site settings', label: 'Settings & alerts', roles: ADMIN, paths: ['/erp/settings', '/erp/welcome', '/api/erp/settings', '/api/erp/notify/telegram', '/api/erp/notify/email', '/api/erp/availability'] },
  { key: 'customize', group: 'Site settings', label: 'Website CMS, colours, text & menus', roles: ADMIN, paths: ['/erp/cms', '/erp/customize', '/api/erp/customize', '/erp/site-text', '/api/erp/site-text', ...r('menu')] },
  { key: 'payment_settings', group: 'Site settings', label: 'Payment methods', roles: ADMIN, paths: ['/erp/payment-settings', '/api/erp/payment-methods'] },
  { key: 'assistant', group: 'Site settings', label: 'AI assistant setup', roles: ADMIN, paths: ['/erp/assistant', '/api/erp/assistant'] },
  { key: 'seo', group: 'Site settings', label: 'SEO & go-live', roles: ADMIN, paths: ['/erp/seo', '/api/erp/seo', ...r('page-seo', 'redirects')] },
  { key: 'logs', group: 'Site settings', label: 'Activity log', roles: ADMIN, paths: ['/erp/logs'] },

  { key: 'team', group: 'Team', label: 'Team board', roles: ALL, paths: ['/erp/team'] },
  { key: 'sales', group: 'Team', label: 'Sales reports', roles: ALL, paths: ['/erp/sales', '/api/erp/sales'] },
  { key: 'see_all', group: 'Team', label: "See everyone's work", hint: "All bookings, enquiries and dream tours. Without it: only their own and the ones nobody has taken", roles: MONEY, paths: [] },
  { key: 'team_head', group: 'Team', label: 'Manager view', hint: "Everyone's tasks, attendance and reports", roles: ADMIN, paths: ['/erp/performance'] },
  { key: 'assign', group: 'Team', label: 'Give work to others', hint: 'Assign tasks, bookings, enquiries and dream tours', roles: [], paths: [] },
];
export const SECTION_KEYS = SECTIONS.map((s) => s.key);
export const SECTION_GROUPS = [...new Set(SECTIONS.map((s) => s.group))];
export const sectionLabel = (k: string) => SECTIONS.find((s) => s.key === k)?.label || k;

/** Everyone who is signed in: dashboard, own tasks, own attendance, own account and phone notifications. */
const BASE = ['/erp/tasks', '/erp/attendance', '/erp/account', '/erp/notifications', '/api/erp/tasks', '/api/erp/attendance', '/api/erp/account', '/api/erp/team/status', '/api/erp/notify/push', '/api/erp/notify/feed', '/api/erp/bookings/*/stay'];
/** Checked by the route itself (super admin, or people the super admin lets share out sections; the media picker). */
const SELF_CHECKED = ['/erp/users', '/api/erp/users', '/erp/access', '/api/erp/access', '/erp/backup', '/api/erp/backup', '/api/erp/media', '/erp/cleanup', '/api/erp/cleanup'];

const parts = (p: string) => p.split('/').filter(Boolean);
function under(path: string, base: string) {
  const a = parts(path); const b = parts(base);
  return a.length >= b.length && b.every((x, i) => x === '*' || x === a[i]);
}

/** Sections that open this address: 'base' for everyone, 'self' when the page checks itself, null for unknown addresses. */
export function sectionsFor(path: string): string[] | 'base' | 'self' | null {
  if (path === '/erp' || path === '/erp/' || BASE.some((b) => under(path, b))) return 'base';
  if (SELF_CHECKED.some((b) => under(path, b))) return 'self';
  // The most specific address wins: /erp/assistant/chats belongs to AI chats, not to AI assistant setup.
  let best = 0; let out: string[] = [];
  for (const s of SECTIONS) for (const p of s.paths) {
    if (!under(path, p)) continue;
    const n = parts(p).length;
    if (n > best) { best = n; out = [s.key]; } else if (n === best && !out.includes(s.key)) out.push(s.key);
  }
  return out.length ? out : null;
}

export const roleSections = (role: string) => SECTIONS.filter((s) => role === 'super_admin' || s.roles.includes(role as RoleKey)).map((s) => s.key);

/** Stored list (JSON text) to clean section keys; null = "the usual ones for the role". */
export function parseSections(v: unknown): string[] | null {
  if (v === null || v === undefined || v === '') return null;
  try {
    const a = typeof v === 'string' ? JSON.parse(v) : v;
    return Array.isArray(a) ? SECTION_KEYS.filter((k) => a.includes(k)) : null;
  } catch { return []; }
}
