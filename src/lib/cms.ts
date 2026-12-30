import { TEXT_AREAS } from './text/areas';

/**
 * ERP > Website CMS: the whole website by part. Each part lists where its content is edited and carries its own texts.
 * A new page or tool? Add its editor here. New interface texts appear by themselves ("Other texts" until they are placed).
 */
export type CmsLink = { label: string; hint?: string; /** ERP address, or "page:tours" for the banner and title of that page. */ href: string };
export type CmsArea = { key: string; title: string; bn: string; view?: string; links: CmsLink[]; /** Settings edited right here. */ settings?: string[]; /** Text parts outside the dictionary. */ parts?: string[] };

const banner = (key: string, name = 'Page title, line under it and photo'): CmsLink => ({ href: `page:${key}`, label: name });
export const CMS_AREAS: CmsArea[] = [
  { key: 'header', title: 'Header & menu', bn: 'উপরের মেনু, লোগো, রং', view: '/', settings: ['appearance'], links: [
    { href: '/erp/r/menu', label: 'Menu items', hint: 'Names, order, links, dropdowns' }, { href: '/erp/customize', label: 'Colours & header buttons', hint: 'Book button, person icon' }] },
  { key: 'home', title: 'Homepage', bn: 'হোমপেজের সব অংশ', view: '/', settings: ['stats'], links: [
    { href: '/erp/hero', label: 'Top photo or video and headline' }, { href: '/erp/r/home-sections', label: 'All sections', hint: 'Order, headings, show or hide' }, { href: 'page:home', label: 'Homepage title for Google' }] },
  { key: 'search', title: 'Search box', bn: 'সার্চ বক্স', view: '/', links: [], parts: ['search'] },
  { key: 'tours', title: 'Tours, events & destinations', bn: 'ট্যুর, ইভেন্ট, গন্তব্য', view: '/tours', links: [
    { href: '/erp/r/tours', label: 'Tour packages', hint: 'Price, photos, day plan' }, { href: '/erp/r/events', label: 'Upcoming events' }, { href: '/erp/r/destinations', label: 'Destinations' },
    banner('tours', 'All tours page'), banner('domestic-tours', 'Domestic page'), banner('international-tours', 'International page'), banner('offbeat-tours', 'Offbeat page'), banner('events', 'Events page'), banner('destinations', 'Destinations page')] },
  { key: 'plan', title: 'Plan your trip form & PDF', bn: 'নিজের ট্যুর সাজানোর ফর্ম ও PDF', view: '/plan-trip', links: [{ href: '/erp/custom-tours', label: 'Requests that came in' }, banner('plan-trip')], parts: ['plan', 'choice'] },
  { key: 'stays', title: 'Houseboats & resorts', bn: 'হাউসবোট ও রিসোর্ট', view: '/houseboats', links: [
    { href: '/erp/r/houseboats', label: 'Houseboats' }, { href: '/erp/r/resorts', label: 'Resorts' }, { href: '/erp/rooms', label: 'Rooms, photos & prices' }, banner('houseboats', 'Houseboats page'), banner('resorts', 'Resorts page')] },
  { key: 'visa', title: 'Visa', bn: 'ভিসা: ফি, ফি-র হিসাব, কাগজপত্র', view: '/visa', links: [{ href: '/erp/r/visas', label: 'Visa services', hint: 'Fee, price details, papers per country' }, banner('visa')] },
  { key: 'offers', title: 'Offers & promo codes', bn: 'অফার ও প্রোমো কোড', view: '/offers', links: [{ href: '/erp/r/offers', label: 'Offers' }, banner('offers')] },
  { key: 'reviews', title: 'Reviews & memories', bn: 'রিভিউ ও অতিথিদের স্মৃতি', view: '/memories', links: [
    { href: '/erp/memories', label: 'Approve reviews and memories' }, { href: '/erp/r/testimonials', label: 'Reviews you add yourself', hint: 'With a Google or Facebook link' }, banner('memories')] },
  { key: 'gallery', title: 'Gallery & videos', bn: 'গ্যালারি ও ভিডিও', view: '/gallery', links: [{ href: '/erp/r/gallery', label: 'Photos & reels' }, { href: '/erp/media', label: 'Media library' }, banner('gallery')] },
  { key: 'booking', title: 'Booking, payment & invoice', bn: 'বুকিং, পেমেন্ট ও ইনভয়েস', view: '/book', settings: ['booking', 'invoice'], links: [
    { href: '/erp/payment-settings', label: 'Payment methods', hint: 'bKash, Nagad, bank' }, { href: '/erp/r/services', label: 'Services & food' }] },
  { key: 'contact', title: 'Contact & office details', bn: 'ঠিকানা, ফোন, WhatsApp, অফিস সময়', view: '/contact', settings: ['business', 'social'], links: [{ href: '/erp/messages', label: 'Messages that came in' }, banner('contact')] },
  { key: 'support', title: 'Support button & AI assistant', bn: 'সাপোর্ট বোতাম ও AI', view: '/', links: [{ href: '/erp/customize', label: 'What the Support button opens' }, { href: '/erp/assistant', label: 'AI assistant' }] },
  { key: 'popup', title: 'Logo animation & popup', bn: 'লোগো অ্যানিমেশন ও পপআপ', view: '/', links: [{ href: '/erp/welcome', label: 'Logo animation & popup', hint: 'On, off, seconds, content' }] },
  { key: 'blog', title: 'Blog', bn: 'ব্লগ', view: '/blog', links: [{ href: '/erp/r/blog', label: 'Posts' }, { href: '/erp/r/blog-categories', label: 'Categories' }, banner('blog')] },
  { key: 'pages', title: 'About, FAQ & policy pages', bn: 'আমাদের সম্পর্কে, প্রশ্নোত্তর, নীতিমালা', view: '/about', links: [{ href: '/erp/r/pages', label: 'Pages' }, { href: '/erp/r/faqs', label: 'Questions & answers' }, banner('about', 'About page title'), banner('faq', 'FAQ page title')] },
  { key: 'footer', title: 'Footer', bn: 'নিচের অংশ', view: '/', settings: ['footer'], links: [{ href: '/erp/r/menu', label: 'Footer links', hint: 'Choose a Footer location' }] },
  { key: 'google', title: 'Google & sharing', bn: 'গুগল ও শেয়ার করার তথ্য', settings: ['seo'], links: [{ href: '/erp/r/page-seo', label: 'Titles and photos of every page' }, { href: '/erp/seo', label: 'SEO & go-live check' }, { href: '/erp/r/redirects', label: 'Redirects' }] },
  { key: 'common', title: 'Words used all over the website', bn: 'সব পেজে থাকা সাধারণ লেখা', links: [] },
  { key: 'other', title: 'Other texts', bn: 'অন্যান্য লেখা', links: [] },
];

const placed: Record<string, string> = Object.fromEntries(Object.entries(TEXT_AREAS).flatMap(([a, keys]) => keys.split(' ').map((k) => [k, a])));
const known = new Set(CMS_AREAS.map((a) => a.key));
/** '' = no page uses this text any more. */
export function areaOf(key: string): string {
  const part = key.includes('.') ? key.split('.')[0] : '';
  if (placed[key] === 'unused') return '';
  const a = part ? CMS_AREAS.find((x) => x.parts?.includes(part))?.key : placed[key];
  return a && known.has(a) ? a : 'other';
}
