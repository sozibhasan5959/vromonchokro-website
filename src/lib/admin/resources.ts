// Declarative description of every CMS-managed table. Used by the server (validation, whitelisted
// columns) and by the client (form rendering). Plain data only: safe to import on both sides.

export type FieldType =
  | 'text' | 'textarea' | 'richtext' | 'number' | 'money' | 'select' | 'checkbox'
  | 'datetime' | 'date' | 'image' | 'gallery' | 'slug' | 'lines' | 'repeater' | 'relation' | 'url' | 'video';

export type Field = {
  name: string;            // column name; for i18n fields the base name (columns name_bn / name_en)
  label: string;
  type: FieldType;
  i18n?: boolean;
  required?: boolean;      // for i18n fields: Bengali required
  max?: number;
  help?: string;
  options?: { value: string; label: string }[];
  relation?: { table: 'destinations' | 'blog_categories' | 'menu_items'; label: string; where?: string };
  subfields?: { name: string; label: string; textarea?: boolean; /** Photos from the library, stored one address per line. */ images?: boolean }[]; // repeater
  group?: 'main' | 'side' | 'seo';
  default?: string | number | boolean;
};

export type Resource = {
  key: string;
  table: string;
  label: string;           // plural
  singular: string;
  fields: Field[];
  list: { col: string; label: string; kind?: 'status' | 'bool' | 'image' | 'date' | 'money' }[];
  search?: string[];
  orderBy: string;
  sortable?: boolean;      // has sort_order with drag/up-down reorder
  hasStatus?: boolean;
  publicPath?: (row: Record<string, any>) => string | null;
  perm?: 'manageContent' | 'manageSettings' | 'verifyPayments';
  filters?: { col: string; label: string; options: { value: string; label: string }[] }[];
  canCreate?: boolean;
  canDelete?: boolean;
};

const STATUS: Field = {
  name: 'status', label: 'Status', type: 'select', group: 'side', default: 'draft',
  options: [
    { value: 'draft', label: 'Draft' },
    { value: 'published', label: 'Published' },
    { value: 'scheduled', label: 'Scheduled' },
    { value: 'archived', label: 'Archived' },
  ],
};
const PUBLISH_AT: Field = { name: 'publish_at', label: 'Publish at (for Scheduled)', type: 'datetime', group: 'side', help: 'Bangladesh time. Goes live automatically at this time.' };
const FEATURED: Field = { name: 'is_featured', label: 'Featured', type: 'checkbox', group: 'side' };
const SORT: Field = { name: 'sort_order', label: 'Sort order', type: 'number', group: 'side', default: 0, help: 'Lower numbers show first.' };
const SEO: Field[] = [
  { name: 'seo_title', label: 'SEO title', type: 'text', i18n: true, max: 255, group: 'seo', help: 'Leave empty to use the main title. About 60 characters.' },
  { name: 'seo_description', label: 'Meta description', type: 'textarea', i18n: true, max: 500, group: 'seo', help: 'About 150 characters.' },
  { name: 'og_image', label: 'Social share image', type: 'image', group: 'seo' },
];
const CURRENCY: Field = { name: 'currency', label: 'Currency', type: 'select', group: 'side', default: 'BDT', options: [{ value: 'BDT', label: 'BDT (৳)' }, { value: 'USD', label: 'USD ($)' }] };
/** Smallest first payment. Empty = the house rules (foreign packages 50%, tickets full, others any amount). */
const MIN_PAY: Field = { name: 'min_pay_percent', label: 'Smallest first payment', type: 'select', group: 'side', help: 'Automatic: international packages at least 50% (Settings > Booking & payments), everything else any amount.', options: [{ value: '', label: 'Automatic' }, { value: '0', label: 'Any amount' }, { value: '30', label: 'At least 30%' }, { value: '50', label: 'At least 50%' }, { value: '100', label: 'Full payment (tickets)' }] };
const DEST: Field = { name: 'destination_id', label: 'Destination', type: 'relation', group: 'side', relation: { table: 'destinations', label: 'name_en' } };
export const SERVICE_KINDS = [
  { value: 'service', label: 'Service' }, { value: 'food', label: 'Food' }, { value: 'transport', label: 'Transport' }, { value: 'ticket', label: 'Ticket / activity' }, { value: 'other', label: 'Other' },
];
const EXPENSE_CATEGORIES = [
  { value: 'supplier', label: 'Supplier / operator' }, { value: 'hotel', label: 'Hotel / resort' }, { value: 'transport', label: 'Transport / ship' },
  { value: 'food', label: 'Food' }, { value: 'guide', label: 'Guide' }, { value: 'visa', label: 'Visa / embassy' }, { value: 'marketing', label: 'Marketing / ads' },
  { value: 'salary', label: 'Salary' }, { value: 'office', label: 'Office / rent / bills' }, { value: 'refund', label: 'Refund to customer' }, { value: 'other', label: 'Other' },
];
const STATUS_FILTER = { col: 'status', label: 'Status', options: STATUS.options! };
const LIST_STATUS = { col: 'status', label: 'Status', kind: 'status' as const };

export const RESOURCES: Resource[] = [
  {
    key: 'tours', table: 'tours', label: 'Tour packages', singular: 'Tour package', orderBy: 'sort_order, id DESC', sortable: true, hasStatus: true,
    publicPath: (r) => `/tours/${r.slug}`, search: ['title_bn', 'title_en', 'slug', 'location_bn'],
    filters: [{ col: 'category', label: 'Category', options: [{ value: 'domestic', label: 'Domestic' }, { value: 'international', label: 'International' }, { value: 'offbeat', label: 'Offbeat' }] }, STATUS_FILTER],
    list: [{ col: 'cover_image', label: '', kind: 'image' }, { col: 'title_bn', label: 'Title' }, { col: 'category', label: 'Category' }, { col: 'price_from', label: 'From', kind: 'money' }, LIST_STATUS, { col: 'updated_at', label: 'Updated', kind: 'date' }],
    fields: [
      { name: 'title', label: 'Title', type: 'text', i18n: true, required: true, max: 255 },
      { name: 'slug', label: 'URL slug', type: 'slug', required: true, help: 'Lowercase English letters, numbers and hyphens. Changing it breaks old links unless you add a redirect.' },
      { name: 'summary', label: 'Short summary', type: 'textarea', i18n: true },
      { name: 'content', label: 'Details', type: 'richtext', i18n: true },
      { name: 'highlights', label: 'Highlights (one per line)', type: 'lines', i18n: true },
      { name: 'inclusions', label: 'Included (one per line)', type: 'lines', i18n: true },
      { name: 'exclusions', label: 'Not included (one per line)', type: 'lines', i18n: true },
      { name: 'packages', label: 'Packages with prices', type: 'repeater', help: 'Standard, Deluxe, 4 star hotel … Each package shows on the tour page as a card with its photos and price, and the guest books that one. Leave empty when the tour has only one price.', subfields: [{ name: 'name_bn', label: 'Package name (বাংলা)' }, { name: 'name_en', label: 'Package name (English)' }, { name: 'price', label: 'Price per person (empty = on request)' }, { name: 'images', label: 'Photos', images: true }, { name: 'note_bn', label: 'Short description (বাংলা)', textarea: true }, { name: 'note_en', label: 'Short description (English)', textarea: true }, { name: 'includes_bn', label: 'What this package has, one per line (বাংলা)', textarea: true }, { name: 'includes_en', label: 'What this package has, one per line (English)', textarea: true }] },
      { name: 'itinerary', label: 'Day-by-day itinerary', type: 'repeater', subfields: [{ name: 'title_bn', label: 'Day title (বাংলা)' }, { name: 'title_en', label: 'Day title (English)' }, { name: 'body_bn', label: 'Plan (বাংলা)', textarea: true }, { name: 'body_en', label: 'Plan (English)', textarea: true }] },
      { name: 'gallery', label: 'Gallery', type: 'gallery' },
      { name: 'doc_items', label: 'Documents to collect from the customer', type: 'repeater', help: 'Each item becomes an upload box on the customer\'s booking page (passport copy, photo, NID...). Files reach this booking in the ERP. Required: type no for optional items.', subfields: [{ name: 'label_bn', label: 'Document (বাংলা)' }, { name: 'label_en', label: 'Document (English)' }, { name: 'note_bn', label: 'Hint (বাংলা)' }, { name: 'note_en', label: 'Hint (English)' }, { name: 'required', label: 'Required? (yes / no)' }] },
      { name: 'category', label: 'Category', type: 'select', group: 'side', required: true, default: 'domestic', options: [{ value: 'domestic', label: 'Domestic' }, { value: 'international', label: 'International' }, { value: 'offbeat', label: 'Offbeat' }] },
      DEST,
      { name: 'cover_image', label: 'Cover image', type: 'image', group: 'side' },
      { name: 'price_from', label: 'Price from', type: 'money', group: 'side', help: 'Leave empty to show "Price on request". With packages, write the lowest price: the tour cards show it.' },
      MIN_PAY,
      CURRENCY,
      { name: 'price_note', label: 'Price note', type: 'text', i18n: true, max: 255, group: 'side', help: 'e.g. per person, from Dhaka' },
      { name: 'duration', label: 'Duration', type: 'text', i18n: true, max: 100, group: 'side' },
      { name: 'location', label: 'Location', type: 'text', i18n: true, max: 160, group: 'side' },
      STATUS, PUBLISH_AT, FEATURED, SORT, ...SEO,
    ],
  },
  {
    key: 'events', table: 'events', label: 'Events', singular: 'Event', orderBy: 'start_at DESC', hasStatus: true,
    publicPath: (r) => `/events/${r.slug}`, search: ['title_bn', 'title_en', 'slug'],
    filters: [{ col: 'category', label: 'Category', options: [{ value: 'domestic', label: 'Domestic' }, { value: 'international', label: 'International' }] }, STATUS_FILTER],
    list: [{ col: 'cover_image', label: '', kind: 'image' }, { col: 'title_bn', label: 'Title' }, { col: 'start_at', label: 'Starts', kind: 'date' }, { col: 'booking_open', label: 'Booking', kind: 'bool' }, LIST_STATUS],
    fields: [
      { name: 'title', label: 'Title', type: 'text', i18n: true, required: true, max: 255 },
      { name: 'slug', label: 'URL slug', type: 'slug', required: true },
      { name: 'summary', label: 'Short summary', type: 'textarea', i18n: true },
      { name: 'content', label: 'Details', type: 'richtext', i18n: true },
      { name: 'gallery', label: 'Gallery', type: 'gallery' },
      { name: 'doc_items', label: 'Documents to collect from the customer', type: 'repeater', help: 'Each item becomes an upload box on the customer\'s booking page (passport copy, photo, NID...). Files reach this booking in the ERP. Required: type no for optional items.', subfields: [{ name: 'label_bn', label: 'Document (বাংলা)' }, { name: 'label_en', label: 'Document (English)' }, { name: 'note_bn', label: 'Hint (বাংলা)' }, { name: 'note_en', label: 'Hint (English)' }, { name: 'required', label: 'Required? (yes / no)' }] },
      { name: 'start_at', label: 'Starts', type: 'datetime', group: 'side', required: true },
      { name: 'end_at', label: 'Ends', type: 'datetime', group: 'side', help: 'After this time the event moves to Past events automatically.' },
      { name: 'booking_open', label: 'Accept enquiries', type: 'checkbox', group: 'side', default: true },
      { name: 'category', label: 'Category', type: 'select', group: 'side', default: 'domestic', options: [{ value: 'domestic', label: 'Domestic' }, { value: 'international', label: 'International' }] },
      DEST,
      { name: 'cover_image', label: 'Cover image', type: 'image', group: 'side' },
      { name: 'price_from', label: 'Price from', type: 'money', group: 'side' },
      MIN_PAY,
      CURRENCY,
      { name: 'price_note', label: 'Price note', type: 'text', i18n: true, max: 255, group: 'side' },
      { name: 'duration', label: 'Duration', type: 'text', i18n: true, max: 100, group: 'side' },
      { name: 'location', label: 'Location', type: 'text', i18n: true, max: 160, group: 'side' },
      STATUS, PUBLISH_AT, FEATURED, SORT, ...SEO,
    ],
  },
  {
    key: 'destinations', table: 'destinations', label: 'Destinations', singular: 'Destination', orderBy: 'sort_order, id', sortable: true, hasStatus: true,
    publicPath: (r) => `/destinations/${r.slug}`, search: ['name_bn', 'name_en', 'slug'],
    filters: [{ col: 'region', label: 'Region', options: [{ value: 'domestic', label: 'Bangladesh' }, { value: 'international', label: 'International' }] }, STATUS_FILTER],
    list: [{ col: 'cover_image', label: '', kind: 'image' }, { col: 'name_bn', label: 'Name' }, { col: 'region', label: 'Region' }, LIST_STATUS],
    fields: [
      { name: 'name', label: 'Name', type: 'text', i18n: true, required: true, max: 160 },
      { name: 'slug', label: 'URL slug', type: 'slug', required: true },
      { name: 'summary', label: 'Short summary', type: 'textarea', i18n: true },
      { name: 'description', label: 'Description', type: 'richtext', i18n: true },
      { name: 'region', label: 'Region', type: 'select', group: 'side', default: 'domestic', options: [{ value: 'domestic', label: 'Bangladesh' }, { value: 'international', label: 'International' }] },
      { name: 'country', label: 'Country', type: 'text', i18n: true, max: 100, group: 'side' },
      { name: 'cover_image', label: 'Cover image', type: 'image', group: 'side' },
      STATUS, PUBLISH_AT, FEATURED, SORT, ...SEO,
    ],
  },
  {
    key: 'visas', table: 'visas', label: 'Visa services', singular: 'Visa service', orderBy: 'sort_order, id', sortable: true, hasStatus: true,
    publicPath: (r) => `/visa/${r.slug}`, search: ['title_bn', 'title_en', 'country_en', 'slug'], filters: [STATUS_FILTER],
    list: [{ col: 'country_bn', label: 'Country' }, { col: 'title_bn', label: 'Title' }, { col: 'fee', label: 'Fee', kind: 'money' }, LIST_STATUS],
    fields: [
      { name: 'title', label: 'Title', type: 'text', i18n: true, required: true, max: 255 },
      { name: 'slug', label: 'URL slug', type: 'slug', required: true },
      { name: 'country', label: 'Country', type: 'text', i18n: true, required: true, max: 100 },
      { name: 'summary', label: 'Short summary', type: 'textarea', i18n: true },
      { name: 'requirements', label: 'Required documents', type: 'richtext', i18n: true },
      { name: 'doc_items', label: 'Documents to collect from the customer', type: 'repeater', help: 'Each item becomes an upload box on the customer\'s booking page (passport copy, photo, NID...). Files reach this booking in the ERP. Required: type no for optional items.', subfields: [{ name: 'label_bn', label: 'Document (বাংলা)' }, { name: 'label_en', label: 'Document (English)' }, { name: 'note_bn', label: 'Hint (বাংলা)' }, { name: 'note_en', label: 'Hint (English)' }, { name: 'required', label: 'Required? (yes / no)' }] },
      { name: 'content', label: 'Details', type: 'richtext', i18n: true },
      { name: 'processing_time', label: 'Processing time', type: 'text', i18n: true, max: 120, group: 'side' },
      { name: 'fee', label: 'Service fee', type: 'money', group: 'side', help: 'Leave empty to show "Contact for fee".' },
      MIN_PAY,
      CURRENCY,
      { name: 'fee_note', label: 'Fee note', type: 'text', i18n: true, max: 255, group: 'side' },
      { name: 'cover_image', label: 'Cover image', type: 'image', group: 'side' },
      STATUS, PUBLISH_AT, FEATURED, SORT, ...SEO,
    ],
  },
  ...(['resort', 'houseboat'] as const).map<Resource>((type) => ({
    key: `${type}s`, table: 'properties', label: type === 'resort' ? 'Resorts' : 'Houseboats', singular: type === 'resort' ? 'Resort' : 'Houseboat',
    orderBy: 'sort_order, id', sortable: true, hasStatus: true, publicPath: (r) => `/${type}s/${r.slug}`, search: ['name_bn', 'name_en', 'slug'], filters: [STATUS_FILTER],
    list: [{ col: 'cover_image', label: '', kind: 'image' }, { col: 'name_bn', label: 'Name' }, { col: 'price_from', label: 'From', kind: 'money' }, LIST_STATUS],
    fields: [
      { name: 'name', label: 'Name', type: 'text', i18n: true, required: true, max: 255 },
      { name: 'slug', label: 'URL slug', type: 'slug', required: true },
      { name: 'summary', label: 'Short summary', type: 'textarea', i18n: true },
      { name: 'content', label: 'Details', type: 'richtext', i18n: true },
      { name: 'amenities', label: 'Amenities (one per line)', type: 'lines', i18n: true },
      { name: 'facts', label: 'Key facts', type: 'repeater', subfields: [{ name: 'label_bn', label: 'Label (বাংলা)' }, { name: 'label_en', label: 'Label (English)' }, { name: 'value', label: 'Value' }] },
      ...(type === 'houseboat' ? [{ name: 'decks', label: 'Decks (boat layout)', type: 'repeater', help: 'One row per deck, front to back or bottom to top: Main deck, Upper deck, Roof deck. Then in Rooms & photos give each cabin its deck, side and row; the website draws the boat with every cabin. "At the front" / "At the back" label the ends of the deck (Lobby, Dining, Front deck …).', subfields: [{ name: 'name_bn', label: 'Deck (বাংলা)' }, { name: 'name_en', label: 'Deck (English)' }, { name: 'note_bn', label: 'Highlight (বাংলা)' }, { name: 'note_en', label: 'Highlight (English)' }, { name: 'front_bn', label: 'At the front (বাংলা)' }, { name: 'front_en', label: 'At the front (English)' }, { name: 'back_bn', label: 'At the back (বাংলা)' }, { name: 'back_en', label: 'At the back (English)' }] } satisfies Field] : []),
      { name: 'onboard', label: type === 'resort' ? 'At the resort' : 'Onboard details', type: 'repeater', help: type === 'resort' ? 'Short sections shown as cards: Location, Restaurant, Pool, Beach, Safety …' : 'Short sections shown as cards: Cruising area, Lobby & lounge, Dining, Rooftop, Safety, Food menu …', subfields: [{ name: 'title_bn', label: 'Title (বাংলা)' }, { name: 'title_en', label: 'Title (English)' }, { name: 'body_bn', label: 'Text (বাংলা)', textarea: true }, { name: 'body_en', label: 'Text (English)', textarea: true }] },
      { name: 'tags', label: 'Tags (one per line)', type: 'lines', i18n: true, help: 'Short words shown as chips at the end of the page: Family, Couple, Sunset view …' },
      { name: 'gallery', label: 'Gallery', type: 'gallery' },
      DEST,
      { name: 'cover_image', label: 'Cover image', type: 'image', group: 'side' },
      { name: 'location', label: 'Location', type: 'text', i18n: true, max: 160, group: 'side' },
      { name: 'price_from', label: 'Price from', type: 'money', group: 'side' },
      MIN_PAY,
      CURRENCY,
      { name: 'price_note', label: 'Price note', type: 'text', i18n: true, max: 255, group: 'side' },
      { name: 'check_in', label: 'Check-in', type: 'text', max: 30, group: 'side' },
      { name: 'check_out', label: 'Check-out', type: 'text', max: 30, group: 'side' },
      { name: 'rooms', label: 'Rooms / cabins', type: 'number', group: 'side' },
      { name: 'max_guests', label: 'Max guests', type: 'number', group: 'side' },
      STATUS, PUBLISH_AT, FEATURED, SORT, ...SEO,
    ],
  })),
  {
    key: 'offers', table: 'offers', label: 'Offers & promo codes', singular: 'Offer', orderBy: 'is_featured DESC, sort_order, id DESC', sortable: true, hasStatus: true,
    publicPath: () => '/offers', search: ['title_bn', 'title_en', 'promo_code'], filters: [STATUS_FILTER],
    list: [{ col: 'image', label: '', kind: 'image' }, { col: 'title_bn', label: 'Offer' }, { col: 'promo_code', label: 'Code' }, { col: 'valid_until', label: 'Valid until', kind: 'date' }, { col: 'used_count', label: 'Used' }, { col: 'is_featured', label: 'Campaign', kind: 'bool' }, { col: 'show_popup', label: 'Popup', kind: 'bool' }, LIST_STATUS],
    fields: [
      { name: 'title', label: 'Offer title', type: 'text', i18n: true, required: true, max: 255, help: 'e.g. Tourism fair: 20% off all Sundarban cruises' },
      { name: 'subtitle', label: 'One-line summary', type: 'text', i18n: true, max: 500 },
      { name: 'details', label: 'Details and conditions', type: 'textarea', i18n: true },
      { name: 'badge', label: 'Badge on the card', type: 'text', i18n: true, max: 60, help: 'Short, e.g. 20% OFF or ৳2,000 ছাড়' },
      { name: 'link_url', label: 'Button link', type: 'url', max: 500, help: 'Where "View offer" goes, e.g. /tours/sundarban-tour. Empty = booking page with the code filled in.' },
      { name: 'image', label: 'Image', type: 'image', group: 'side' },
      { name: 'promo_code', label: 'Promo code', type: 'text', max: 40, group: 'side', help: 'Capital letters, numbers and hyphens, e.g. FAIR20. Leave empty for an offer without a code.' },
      { name: 'discount_type', label: 'Discount', type: 'select', group: 'side', default: 'none', options: [{ value: 'none', label: 'No automatic discount' }, { value: 'percent', label: 'Percent (%)' }, { value: 'fixed', label: 'Fixed amount (৳)' }], help: 'Applied to the booking estimate when the customer enters the code. Staff can still change the final price.' },
      { name: 'discount_value', label: 'Discount value', type: 'money', group: 'side', default: 0 },
      { name: 'max_discount', label: 'Maximum discount (৳)', type: 'money', group: 'side', help: 'Optional cap for percent discounts' },
      { name: 'min_amount', label: 'Minimum booking amount (৳)', type: 'money', group: 'side' },
      { name: 'applies_to', label: 'Applies to', type: 'select', group: 'side', default: 'all', options: [{ value: 'all', label: 'Everything' }, { value: 'tour', label: 'Tour packages' }, { value: 'event', label: 'Events' }, { value: 'property', label: 'Resorts & houseboats' }, { value: 'visa', label: 'Visa services' }] },
      { name: 'valid_from', label: 'Starts on', type: 'date', group: 'side' },
      { name: 'valid_until', label: 'Ends on', type: 'date', group: 'side', help: 'The offer hides itself after this day.' },
      { name: 'usage_limit', label: 'Usage limit', type: 'number', group: 'side', help: 'Optional. The code stops working after this many bookings.' },
      { name: 'is_featured', label: 'Campaign banner (big banner on Offers page and homepage)', type: 'checkbox', group: 'side' },
      { name: 'show_popup', label: 'Show as popup after the logo intro', type: 'checkbox', group: 'side', help: 'First-time visitors see it in the centre of the screen for a few seconds. If several offers have this on, the newest one shows. Seconds, on/off and how often: Site > Logo animation & popup.' },
      STATUS, PUBLISH_AT, SORT,
    ],
  },
  {
    key: 'expenses', table: 'expenses', label: 'Expenses', singular: 'Expense', orderBy: 'spent_on DESC, id DESC', perm: 'verifyPayments', search: ['title', 'paid_to', 'reference', 'invoice_no'],
    filters: [{ col: 'category', label: 'Category', options: EXPENSE_CATEGORIES }],
    list: [{ col: 'spent_on', label: 'Date', kind: 'date' }, { col: 'title', label: 'Expense' }, { col: 'category', label: 'Category' }, { col: 'paid_to', label: 'Paid to' }, { col: 'invoice_no', label: 'Booking' }, { col: 'amount', label: 'Amount', kind: 'money' }],
    fields: [
      { name: 'title', label: 'What was paid for', type: 'text', required: true, max: 255, help: 'e.g. Cruise ship advance for 10 Feb group' },
      { name: 'amount', label: 'Amount (৳)', type: 'money', required: true },
      { name: 'paid_to', label: 'Paid to', type: 'text', max: 160 },
      { name: 'notes', label: 'Notes', type: 'textarea' },
      { name: 'spent_on', label: 'Date', type: 'date', required: true, group: 'side' },
      { name: 'category', label: 'Category', type: 'select', group: 'side', default: 'other', options: EXPENSE_CATEGORIES },
      { name: 'method', label: 'Paid by', type: 'select', group: 'side', default: 'cash', options: [{ value: 'cash', label: 'Cash' }, { value: 'bkash', label: 'bKash' }, { value: 'nagad', label: 'Nagad' }, { value: 'rocket', label: 'Rocket' }, { value: 'bank', label: 'Bank' }, { value: 'card', label: 'Card' }, { value: 'other', label: 'Other' }] },
      { name: 'reference', label: 'Receipt / reference no.', type: 'text', max: 120, group: 'side' },
      { name: 'invoice_no', label: 'Booking invoice (optional)', type: 'text', max: 24, group: 'side', help: 'e.g. VC-2612-00012, to see profit per booking' },
    ],
  },
  {
    key: 'services', table: 'service_catalog', label: 'Services & food', singular: 'Service / food item', orderBy: 'sort_order, id', sortable: true, perm: 'verifyPayments',
    search: ['name_bn', 'name_en'],
    filters: [{ col: 'kind', label: 'Type', options: SERVICE_KINDS }],
    list: [{ col: 'name_en', label: 'Name' }, { col: 'kind', label: 'Type' }, { col: 'unit_en', label: 'Unit' }, { col: 'price', label: 'Price', kind: 'money' }, { col: 'is_active', label: 'Active', kind: 'bool' }],
    fields: [
      { name: 'name', label: 'Name', type: 'text', i18n: true, required: true, max: 160, help: 'e.g. Tour guide, Room cleaning, Lunch, Bungee jumping' },
      { name: 'unit', label: 'Unit', type: 'text', i18n: true, max: 60, help: 'What the price is for: person, day, plate, trip…' },
      { name: 'price', label: 'Price per unit (৳)', type: 'money', required: true, help: 'Staff can still change the price on a booking.' },
      { name: 'kind', label: 'Type', type: 'select', group: 'side', default: 'service', options: SERVICE_KINDS },
      { name: 'is_active', label: 'Active (shown on the booking form)', type: 'checkbox', group: 'side', default: true },
      SORT,
    ],
  },
  {
    key: 'blog', table: 'blog_posts', label: 'Blog posts', singular: 'Blog post', orderBy: 'COALESCE(published_at, created_at) DESC', hasStatus: true,
    publicPath: (r) => `/blog/${r.slug}`, search: ['title_bn', 'title_en', 'slug', 'tags'], filters: [STATUS_FILTER],
    list: [{ col: 'cover_image', label: '', kind: 'image' }, { col: 'title_bn', label: 'Title' }, LIST_STATUS, { col: 'published_at', label: 'Published', kind: 'date' }],
    fields: [
      { name: 'title', label: 'Title', type: 'text', i18n: true, required: true, max: 255 },
      { name: 'slug', label: 'URL slug', type: 'slug', required: true },
      { name: 'excerpt', label: 'Excerpt', type: 'textarea', i18n: true },
      { name: 'content', label: 'Article', type: 'richtext', i18n: true },
      { name: 'category_id', label: 'Category', type: 'relation', group: 'side', relation: { table: 'blog_categories', label: 'name_en' } },
      { name: 'cover_image', label: 'Cover image', type: 'image', group: 'side' },
      { name: 'author_name', label: 'Author', type: 'text', max: 120, group: 'side' },
      { name: 'tags', label: 'Tags (comma separated)', type: 'text', max: 500, group: 'side' },
      STATUS, PUBLISH_AT, FEATURED, ...SEO,
    ],
  },
  {
    key: 'blog-categories', table: 'blog_categories', label: 'Blog categories', singular: 'Blog category', orderBy: 'sort_order, id', sortable: true,
    list: [{ col: 'name_bn', label: 'Name' }, { col: 'slug', label: 'Slug' }],
    fields: [{ name: 'name', label: 'Name', type: 'text', i18n: true, required: true, max: 160 }, { name: 'slug', label: 'URL slug', type: 'slug', required: true }, SORT],
  },
  {
    key: 'testimonials', table: 'testimonials', label: 'Reviews & testimonials', singular: 'Testimonial', orderBy: 'sort_order, id', sortable: true, hasStatus: true, filters: [STATUS_FILTER],
    list: [{ col: 'name', label: 'Name' }, { col: 'quote_bn', label: 'Quote' }, LIST_STATUS],
    fields: [
      { name: 'quote', label: 'Quote', type: 'textarea', i18n: true, required: true },
      { name: 'name', label: 'Guest name', type: 'text', max: 120, help: 'Only publish names the guest agreed to share.' },
      { name: 'location', label: 'Guest location', type: 'text', max: 120 },
      { name: 'tour_label', label: 'Trip', type: 'text', max: 160 },
      { name: 'source_url', label: 'Link to the original review', type: 'url', max: 500, help: 'Google Maps or Facebook review link. Shown as "Read on Google/Facebook".' },
      { name: 'rating', label: 'Rating (1-5)', type: 'number', group: 'side' },
      { name: 'source', label: 'Review from', type: 'select', group: 'side', default: 'manual', options: [{ value: 'manual', label: 'Guest (entered by staff)' }, { value: 'google', label: 'Google review' }, { value: 'facebook', label: 'Facebook review' }] },
      { name: 'photo', label: 'Photo', type: 'image', group: 'side' },
      STATUS, PUBLISH_AT, SORT,
    ],
  },
  {
    key: 'faqs', table: 'faqs', label: 'FAQ', singular: 'Question', orderBy: 'sort_order, id', sortable: true, hasStatus: true, filters: [STATUS_FILTER],
    list: [{ col: 'question_bn', label: 'Question' }, { col: 'category', label: 'Group' }, LIST_STATUS],
    fields: [
      { name: 'question', label: 'Question', type: 'text', i18n: true, required: true, max: 500 },
      { name: 'answer', label: 'Answer', type: 'textarea', i18n: true, required: true },
      { name: 'category', label: 'Group', type: 'text', max: 50, group: 'side', default: 'general' },
      STATUS, PUBLISH_AT, SORT,
    ],
  },
  {
    key: 'gallery', table: 'gallery_items', label: 'Gallery & reels', singular: 'Gallery item', orderBy: 'sort_order, id', sortable: true, hasStatus: true,
    filters: [{ col: 'kind', label: 'Type', options: [{ value: 'photo', label: 'Photo' }, { value: 'reel', label: 'Reel / video' }] }, STATUS_FILTER],
    list: [{ col: 'image', label: '', kind: 'image' }, { col: 'title_bn', label: 'Title' }, { col: 'kind', label: 'Type' }, { col: 'album', label: 'Album' }, LIST_STATUS],
    fields: [
      { name: 'title', label: 'Caption', type: 'text', i18n: true, max: 255 },
      { name: 'image', label: 'Image / thumbnail', type: 'image', required: true },
      { name: 'video_url', label: 'Video (for reels)', type: 'video', max: 500, help: 'YouTube / Shorts, Facebook reel, Instagram reel, TikTok, Cloudinary or an uploaded .mp4 link.' },
      { name: 'kind', label: 'Type', type: 'select', group: 'side', default: 'photo', options: [{ value: 'photo', label: 'Photo' }, { value: 'reel', label: 'Reel / video' }] },
      { name: 'album', label: 'Album', type: 'text', max: 100, group: 'side' },
      STATUS, PUBLISH_AT, SORT,
    ],
  },
  {
    key: 'hero-slides', table: 'hero_slides', label: 'Hero slides', singular: 'Hero slide', orderBy: 'sort_order, id', sortable: true, hasStatus: true,
    list: [{ col: 'image', label: '', kind: 'image' }, { col: 'title_bn', label: 'Title' }, LIST_STATUS],
    fields: [
      { name: 'title', label: 'Place / headline', type: 'text', i18n: true, required: true, max: 255 },
      { name: 'subtitle', label: 'Subtitle', type: 'text', i18n: true, max: 500 },
      { name: 'image', label: 'Image (wide, at least 1600px)', type: 'image', required: true },
      { name: 'link_url', label: 'Link', type: 'url', max: 500, help: 'Site path like /tours/sajek or a full URL' },
      STATUS, PUBLISH_AT, SORT,
    ],
  },
  {
    key: 'home-sections', table: 'home_sections', label: 'Homepage sections', singular: 'Homepage section', orderBy: 'sort_order, id', sortable: true, canCreate: false, canDelete: false,
    list: [{ col: 'section_key', label: 'Section' }, { col: 'heading_bn', label: 'Heading' }, { col: 'is_visible', label: 'Visible', kind: 'bool' }],
    fields: [
      { name: 'heading', label: 'Heading', type: 'text', i18n: true, max: 255 },
      { name: 'subheading', label: 'Subheading', type: 'textarea', i18n: true },
      { name: 'button_label', label: 'Button label', type: 'text', i18n: true, max: 100 },
      { name: 'button_url', label: 'Button link', type: 'url', max: 500 },
      { name: 'image', label: 'Section image (where used)', type: 'image', help: 'Featured video: the cover picture shown before the video plays.' },
      { name: 'media_url', label: 'Video (Featured video section)', type: 'video', max: 500, help: 'YouTube, Facebook, Cloudinary or an uploaded .mp4 link. Pick a file from Media library > Videos, or paste a link.' },
      { name: 'is_visible', label: 'Show on homepage', type: 'checkbox', group: 'side', default: true },
      { name: 'max_items', label: 'Items to show', type: 'number', group: 'side' },
      SORT,
    ],
  },
  {
    key: 'menu', table: 'menu_items', label: 'Menus', singular: 'Menu item', orderBy: "FIELD(location,'header','footer_explore','footer_company','footer_legal'), COALESCE(parent_id, id), parent_id IS NOT NULL, sort_order, id", sortable: true, perm: 'manageSettings',
    filters: [{ col: 'location', label: 'Location', options: [{ value: 'header', label: 'Header' }, { value: 'footer_explore', label: 'Footer: Explore' }, { value: 'footer_company', label: 'Footer: Company' }, { value: 'footer_legal', label: 'Footer: Legal' }] }],
    list: [{ col: 'label_bn', label: 'Label' }, { col: 'url', label: 'Link' }, { col: 'location', label: 'Location' }, { col: 'is_visible', label: 'Visible', kind: 'bool' }],
    fields: [
      { name: 'label', label: 'Label', type: 'text', i18n: true, required: true, max: 120 },
      { name: 'badge', label: 'Small badge next to the label', type: 'text', i18n: true, max: 20, help: 'Optional, e.g. DEALS or NEW. Leave empty for none.' },
      { name: 'url', label: 'Link', type: 'url', required: true, max: 500, help: 'Site path like /tours (the language prefix is added automatically) or a full URL' },
      { name: 'location', label: 'Location', type: 'select', group: 'side', default: 'header', options: [{ value: 'header', label: 'Header' }, { value: 'footer_explore', label: 'Footer: Explore' }, { value: 'footer_company', label: 'Footer: Company' }, { value: 'footer_legal', label: 'Footer: Legal' }] },
      { name: 'parent_id', label: 'Parent (header dropdowns)', type: 'relation', group: 'side', relation: { table: 'menu_items', label: 'label_en', where: "location = 'header' AND parent_id IS NULL" } },
      { name: 'is_visible', label: 'Visible', type: 'checkbox', group: 'side', default: true },
      { name: 'open_new_tab', label: 'Open in new tab', type: 'checkbox', group: 'side' },
      SORT,
    ],
  },
  {
    key: 'pages', table: 'pages', label: 'Pages', singular: 'Page', orderBy: 'slug', hasStatus: true,
    publicPath: (r) => `/${r.slug}`, list: [{ col: 'title_bn', label: 'Title' }, { col: 'slug', label: 'Slug' }, LIST_STATUS, { col: 'updated_at', label: 'Updated', kind: 'date' }],
    fields: [
      { name: 'title', label: 'Title', type: 'text', i18n: true, required: true, max: 255 },
      { name: 'slug', label: 'Slug', type: 'slug', required: true, help: 'about, terms and privacy-policy are used by the site. Other slugs are kept for future pages.' },
      { name: 'content', label: 'Content', type: 'richtext', i18n: true },
      STATUS, PUBLISH_AT,
      { name: 'seo_title', label: 'SEO title', type: 'text', i18n: true, max: 255, group: 'seo' },
      { name: 'seo_description', label: 'Meta description', type: 'textarea', i18n: true, max: 500, group: 'seo' },
    ],
  },
  {
    key: 'page-seo', table: 'page_seo', label: 'Page banners & SEO', singular: 'Page banner & SEO', orderBy: 'page_key', perm: 'manageSettings', canCreate: true,
    list: [{ col: 'og_image', label: '', kind: 'image' }, { col: 'page_key', label: 'Page' }, { col: 'title_bn', label: 'Title' }, { col: 'updated_at', label: 'Updated', kind: 'date' }],
    fields: [
      { name: 'page_key', label: 'Page key', type: 'slug', required: true, help: 'home, tours, events, visa, resorts, houseboats, blog, about, contact, faq ...' },
      { name: 'title', label: 'SEO title', type: 'text', i18n: true, max: 255 },
      { name: 'description', label: 'Meta description', type: 'textarea', i18n: true, max: 500 },
      { name: 'og_image', label: 'Banner image (top of the page) and social share image', type: 'image', help: 'Shown behind the page title on listing pages (tours, resorts, houseboats, visa, events, blog, offers, gallery, contact, FAQ ...) and when the page is shared.' },
    ],
  },
  {
    key: 'redirects', table: 'redirects', label: 'Redirects', singular: 'Redirect', orderBy: 'id DESC', perm: 'manageSettings', search: ['from_path', 'to_path'],
    list: [{ col: 'from_path', label: 'From' }, { col: 'to_path', label: 'To' }, { col: 'status_code', label: 'Code' }, { col: 'hits', label: 'Hits' }, { col: 'is_active', label: 'Active', kind: 'bool' }],
    fields: [
      { name: 'from_path', label: 'Old path', type: 'url', required: true, max: 500, help: 'Path only, starting with /. Example: /tour-package/sajek-valley' },
      { name: 'to_path', label: 'New path or URL', type: 'url', required: true, max: 500 },
      { name: 'status_code', label: 'Type', type: 'select', default: '301', options: [{ value: '301', label: '301 permanent' }, { value: '302', label: '302 temporary' }] },
      { name: 'is_active', label: 'Active', type: 'checkbox', default: true },
    ],
  },
];

export function getResource(key: string): Resource | undefined {
  return RESOURCES.find((r) => r.key === key);
}

/** Fixed WHERE fragment for resources that share a table (properties). */
export function scopeOf(r: Resource): { where: string; values: Record<string, string> } | null {
  if (r.table === 'properties') { const type = r.key === 'resorts' ? 'resort' : 'houseboat'; return { where: 'type = ?', values: { type } }; }
  return null;
}

/** Physical columns a field writes to. */
export function columnsOf(f: Field): string[] {
  return f.i18n ? [`${f.name}_bn`, `${f.name}_en`] : [f.name];
}
