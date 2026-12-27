// Editable site settings, one JSON document per group in the `settings` table.
import { LIMITS } from '@/lib/welcome';

export type SettingField = {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'url' | 'email' | 'phone' | 'checkbox' | 'number' | 'image' | 'pattern' | 'select';
  options?: { v: string; l: string }[]; // for type 'select'
  pattern?: string;      // for type 'pattern' (regex source, validated server-side too)
  help?: string;
  max?: number;          // longest text, or the largest number
  min?: number;          // for type 'number'
  orZero?: boolean;      // for type 'number': 0 is fine too (means "no limit")
  page?: boolean;        // edited on its own ERP page, not in the Settings form
  half?: boolean;
};
export type SettingGroup = { key: string; label: string; description: string; fields?: SettingField[]; list?: { key: string; label: string }[] };

const opt = (...v: string[]) => v.map((x) => ({ v: x, l: x }));

export const SETTING_GROUPS: SettingGroup[] = [
  {
    key: 'business', label: 'Business details', description: 'Shown in the header, footer, contact page and structured data for Google.',
    fields: [
      { key: 'name_bn', label: 'Business name (বাংলা)', type: 'text', half: true },
      { key: 'name_en', label: 'Business name (English)', type: 'text', half: true },
      { key: 'tagline_bn', label: 'Tagline (বাংলা)', type: 'text', half: true },
      { key: 'tagline_en', label: 'Tagline (English)', type: 'text', half: true },
      { key: 'address_bn', label: 'Address (বাংলা)', type: 'textarea', half: true },
      { key: 'address_en', label: 'Address (English)', type: 'textarea', half: true },
      { key: 'phone_primary', label: 'Primary phone', type: 'phone', half: true },
      { key: 'phone_alt', label: 'Second phone', type: 'phone', half: true },
      { key: 'email', label: 'Main email', type: 'email', half: true },
      { key: 'email_sales', label: 'Sales email', type: 'email', half: true },
      { key: 'whatsapp', label: 'WhatsApp number (with country code, e.g. 8801888001280)', type: 'phone', half: true },
      { key: 'established', label: 'Established (year)', type: 'text', half: true },
      { key: 'hours_bn', label: 'Office hours (বাংলা)', type: 'text', half: true },
      { key: 'hours_en', label: 'Office hours (English)', type: 'text', half: true },
      { key: 'guests_served', label: 'Guests served (e.g. 3,500+)', type: 'text', half: true },
      { key: 'map_embed_url', label: 'Google Maps embed URL', type: 'url', help: 'Google Maps > Share > Embed a map > copy only the src="…" URL (starts with https://www.google.com/maps/embed).' },
      { key: 'latitude', label: 'Latitude', type: 'text', half: true },
      { key: 'longitude', label: 'Longitude', type: 'text', half: true },
    ],
  },
  {
    key: 'social', label: 'Social links', description: 'Empty links are hidden on the site.',
    fields: [
      { key: 'facebook', label: 'Facebook page', type: 'url' },
      { key: 'instagram', label: 'Instagram', type: 'url' },
      { key: 'youtube', label: 'YouTube', type: 'url' },
      { key: 'tiktok', label: 'TikTok', type: 'url' },
      { key: 'linkedin', label: 'LinkedIn', type: 'url' },
    ],
  },
  {
    key: 'seo', label: 'SEO & analytics', description: 'Defaults used when a page has no SEO title or description of its own.',
    fields: [
      { key: 'site_url', label: 'Site URL', type: 'url', help: 'https://vromonchokro.com. The SITE_URL environment variable overrides this.' },
      { key: 'default_title_bn', label: 'Default title (বাংলা)', type: 'text', half: true },
      { key: 'default_title_en', label: 'Default title (English)', type: 'text', half: true },
      { key: 'title_template_bn', label: 'Title template (বাংলা)', type: 'text', half: true, help: '%s is replaced by the page title' },
      { key: 'title_template_en', label: 'Title template (English)', type: 'text', half: true },
      { key: 'default_description_bn', label: 'Default description (বাংলা)', type: 'textarea', half: true },
      { key: 'default_description_en', label: 'Default description (English)', type: 'textarea', half: true },
      { key: 'og_image', label: 'Default social share image', type: 'image' },
      { key: 'google_analytics_id', label: 'Google Analytics 4 ID', type: 'pattern', pattern: '^G-[A-Z0-9]{4,20}$', half: true, help: 'Format G-XXXXXXX. Leave empty to disable.' },
      { key: 'google_site_verification', label: 'Search Console verification code', type: 'pattern', pattern: '^[A-Za-z0-9_-]{10,100}$', half: true, help: 'Only the content="…" value of the HTML tag method. Or upload the HTML file in SEO & go-live.' },
      { key: 'bing_site_verification', label: 'Bing Webmaster verification code', type: 'pattern', pattern: '^[A-Za-z0-9]{10,64}$', half: true, help: 'Only the content="…" value of the msvalidate.01 tag.' },
      { key: 'facebook_domain_verification', label: 'Facebook domain verification code', type: 'pattern', pattern: '^[a-z0-9]{10,64}$', half: true, help: 'Meta Business Suite > Brand safety > Domains > Meta-tag method: only the content value.' },
      { key: 'facebook_pixel_id', label: 'Facebook Pixel ID', type: 'pattern', pattern: '^[0-9]{6,20}$', half: true, help: 'Stored for later. Not loaded yet (needs a cookie notice).' },
      { key: 'robots_noindex', label: 'Hide the whole site from search engines (staging only)', type: 'checkbox' },
    ],
  },
  {
    key: 'announcement', label: 'Announcement bar', description: 'Thin strip above the header.',
    fields: [
      { key: 'enabled', label: 'Show announcement', type: 'checkbox' },
      { key: 'text_bn', label: 'Text (বাংলা)', type: 'text', half: true },
      { key: 'text_en', label: 'Text (English)', type: 'text', half: true },
      { key: 'url', label: 'Link (optional)', type: 'url' },
    ],
  },
  {
    key: 'footer', label: 'Footer', description: 'Footer text. Footer links are edited under Menus.',
    fields: [
      { key: 'about_bn', label: 'About text (বাংলা)', type: 'textarea', half: true },
      { key: 'about_en', label: 'About text (English)', type: 'textarea', half: true },
      { key: 'copyright_bn', label: 'Copyright (বাংলা)', type: 'text', half: true },
      { key: 'copyright_en', label: 'Copyright (English)', type: 'text', half: true },
    ],
  },
  {
    key: 'tour_plan', label: 'Tour plans', description: 'What every new tour plan (quotation) starts with. Staff can still change it on each plan.',
    fields: [
      { key: 'valid_days', label: 'Price holds for how many days', type: 'pattern', pattern: '^[1-9]\\d?$', half: true, help: 'Empty = 7' },
      { key: 'advance', label: 'Advance to book, in percent', type: 'pattern', pattern: '^(\\d{1,2}|100)$', half: true, help: 'Empty = the advance in Booking & payments' },
      { key: 'terms_bn', label: 'Terms, one per line (বাংলা)', type: 'textarea', half: true, max: 3000 },
      { key: 'terms_en', label: 'Terms, one per line (English)', type: 'textarea', half: true, max: 3000 },
      { key: 'note_bn', label: 'Special note (বাংলা)', type: 'textarea', half: true, max: 600 },
      { key: 'note_en', label: 'Special note (English)', type: 'textarea', half: true, max: 600 },
    ],
  },
  {
    key: 'invoice', label: 'Invoice', description: 'Default look of printed invoices. Staff can still pick another template or paper size on each invoice before printing.',
    fields: [
      { key: 'template', label: 'Default template', type: 'select', half: true, options: [{ v: 'signature', l: 'Signature (logo side band, recommended)' }, { v: 'classic', l: 'Classic (bordered, formal)' }, { v: 'modern', l: 'Modern (green header band)' }, { v: 'compact', l: 'Compact (minimal, fits A5)' }] },
      { key: 'paper', label: 'Default paper size', type: 'select', half: true, options: [{ v: 'A4', l: 'A4 (210 × 297 mm)' }, { v: 'A5', l: 'A5 (148 × 210 mm)' }, { v: 'Letter', l: 'US Letter' }], help: 'A4 is standard in Bangladesh. The print window uses this size automatically.' },
      { key: 'copies', label: 'Copies printed by default', type: 'select', half: true, options: [{ v: 'both', l: 'Customer copy + office copy' }, { v: 'customer', l: 'Customer copy only' }, { v: 'office', l: 'Office copy only' }] },
      { key: 'signature_label', label: 'Signature line text', type: 'text', half: true, help: 'e.g. Authorised signature' },
      { key: 'logo', label: 'Invoice logo (dark or colour logo on a light background works best)', type: 'image', help: 'Leave empty to use the built-in dark version of the logo.' },
      { key: 'show_payment_methods', label: 'Print payment details (bKash, bank…) on the customer copy', type: 'checkbox' },
      { key: 'terms_en', label: 'Terms (English)', type: 'textarea', half: true, max: 1500 },
      { key: 'terms_bn', label: 'Terms (বাংলা)', type: 'textarea', half: true, max: 1500 },
      { key: 'footer_en', label: 'Footer line (English)', type: 'text', half: true },
      { key: 'footer_bn', label: 'Footer line (বাংলা)', type: 'text', half: true },
    ],
  },
  {
    key: 'booking', label: 'Booking & payments', description: 'How website bookings and online payments behave.',
    fields: [
      { key: 'payment_at_booking', label: 'Payment step in the booking form', type: 'select', half: true, options: [{ v: 'optional', l: 'On: guest pays first, then gets the confirmation page' }, { v: 'off', l: 'Off: no payment step, pay after confirmation' }], help: 'Needs at least one manual method (bKash, Nagad, Rocket or bank) turned on in Payment methods.' },
      { key: 'advance_percent', label: 'Suggested advance (% of total)', type: 'pattern', pattern: '^(100|[1-9]?[0-9])$', half: true, help: 'Only a quick button on the payment page, e.g. 30. Guests type any amount they like.' },
      { key: 'foreign_min_percent', label: 'Foreign packages: smallest first payment (%)', type: 'pattern', pattern: '^(100|[1-9]?[0-9])$', half: true, help: 'Used for every international tour and event. Empty = 50. A package or a single booking can have its own rule. Tickets are always paid in full.' },
      { key: 'online_pay_before_confirm', label: 'Allow online payment before staff confirm the booking (only when the price is already confirmed)', type: 'checkbox' },
    ],
  },
  {
    key: 'media', label: 'Media & Cloudinary', description: 'Where uploaded photos and videos are stored. With Cloudinary on, files go from your browser straight to Cloudinary: no disk space, bandwidth or CPU used on this hosting, and images are resized on Cloudinary\'s CDN.',
    fields: [
      { key: 'cloudinary_cloud_name', label: 'Cloudinary cloud name', type: 'pattern', pattern: '^[A-Za-z0-9_-]{2,60}$', half: true, help: 'Cloudinary Console > Dashboard > "Cloud name".' },
      { key: 'cloudinary_upload_preset', label: 'Unsigned upload preset', type: 'pattern', pattern: '^[A-Za-z0-9_-]{2,80}$', half: true, help: 'Settings > Upload > Upload presets > Add: Signing mode "Unsigned", folder e.g. vromonchokro. Copy its name here. Never paste the API secret.' },
      { key: 'use_cloudinary', label: 'Upload new ERP files to Cloudinary', type: 'checkbox' },
      { key: 'video_max_mb', label: 'Largest video upload (MB)', type: 'pattern', pattern: '^([5-9]|[1-9][0-9]|[12][0-9]{2}|300)$', half: true, help: 'Default 200 (enough for a hero drone video). Cloudinary free plan allows up to 100 MB per video; paid plans more. Without Cloudinary, the hosting may also limit request size.' },
      { key: 'memories_enabled', label: 'Let guests submit memories (photos, videos, post links) on /memories', type: 'checkbox' },
      { key: 'memories_max_photos', label: 'Photos per guest memory', type: 'pattern', pattern: '^([1-9]|1[0-2])$', half: true, help: '1 to 12. Photos are resized to WebP on this server.' },
      { key: 'memories_video_mb', label: 'Guest video size limit (MB)', type: 'pattern', pattern: '^(0|[1-9]|[1-9][0-9]|100)$', half: true, help: '0 turns off guest video uploads (links still work). Default 50.' },
    ],
  },
  {
    key: 'appearance', label: 'Logo', description: 'The website logo. The logo animation and the popup have their own page: Site > Logo animation & popup.',
    fields: [
      { key: 'site_logo', label: 'Website logo (header and footer)', type: 'image', help: 'Use a white or light logo with a transparent background: it sits on the dark green header and footer. Leave empty to keep the built-in logo.' },
      // Logo animation & popup (/erp/welcome): checked here, edited there. Meaning and defaults: src/lib/welcome.ts
      { key: 'intro_mode', label: 'Logo animation', type: 'select', page: true, options: opt('every_load', 'session', 'off') },
      { key: 'intro_seconds', label: 'Logo animation seconds', type: 'number', page: true, ...LIMITS.intro },
      { key: 'intro_style', label: 'Logo animation look', type: 'select', page: true, options: opt('full', 'walk', 'simple') },
      { key: 'intro_pages', label: 'Logo animation pages', type: 'select', page: true, options: opt('all', 'home') },
      { key: 'popup_mode', label: 'Popup', type: 'select', page: true, options: opt('auto', 'picks', 'offer', 'off') },
      { key: 'popup_seconds', label: 'Popup seconds', type: 'number', page: true, ...LIMITS.popup, orZero: true },
      { key: 'popup_delay', label: 'Popup waits', type: 'number', page: true, ...LIMITS.delay },
      { key: 'popup_repeat', label: 'Popup how often', type: 'select', page: true, options: opt('visit', 'day', 'every') },
      { key: 'popup_pages', label: 'Popup pages', type: 'select', page: true, options: opt('all', 'home') },
    ],
  },
  {
    key: 'office', label: 'Office & team', description: 'Office hours for staff attendance, and who gets new website enquiries and questions.',
    fields: [
      { key: 'office_start', label: 'Office starts at (24-hour, e.g. 10:00)', type: 'pattern', pattern: '^([01]?[0-9]|2[0-3]):[0-5][0-9]$', half: true, help: 'Staff who tap "I am in" later than this (plus the grace minutes) are marked late.' },
      { key: 'late_grace', label: 'Grace minutes before "late"', type: 'pattern', pattern: '^([0-9]|[1-9][0-9]|1[0-7][0-9]|180)$', half: true, help: 'Default 15.' },
      { key: 'weekly_off', label: 'Weekly holiday', type: 'select', half: true, options: [{ v: 'fri', l: 'Friday' }, { v: 'fri_sat', l: 'Friday and Saturday' }, { v: 'sat', l: 'Saturday' }, { v: 'sun', l: 'Sunday' }, { v: 'none', l: 'No weekly holiday' }], help: 'Not counted as absent in the monthly report.' },
      { key: 'auto_assign', label: 'New website enquiries and questions', type: 'select', half: true, options: [{ v: 'on', l: 'Assign automatically to the least busy support / reservations person' }, { v: 'off', l: 'Leave unassigned (assign by hand)' }] },
    ],
  },
  {
    key: 'stats', label: 'Trust numbers', description: 'Numbers shown on the homepage and About page. Use only figures you can stand behind.',
    list: [{ key: 'value', label: 'Number' }, { key: 'label_bn', label: 'Label (বাংলা)' }, { key: 'label_en', label: 'Label (English)' }],
  },
];

export const getSettingGroup = (k: string) => SETTING_GROUPS.find((g) => g.key === k);
