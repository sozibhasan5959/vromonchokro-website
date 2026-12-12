"""One-off: turn the scraped WordPress content into curated seed JSON for the new CMS.
Every value below comes from vromonchokro.com (REST API + rendered pages, fetched 2026-12-12)."""
import json, re, html, os

S = os.environ.get('WP_SCRAPE_DIR', './wp-scrape/')  # folder with the scraped REST API JSON and HTML
OUT = '/home/user/vromonchokro/database/seed-data/'
c = json.load(open(S + 'content.json'))
imap = json.load(open(OUT + 'image-map.json'))
padma = json.load(open(OUT + 'padma-gallery.json'))  # curated: flyers, bathroom shots and duplicates removed


def img(k):
    u = c[k]['image']
    return imap[u]['path'] if u and u in imap else None


def clean(h):
    h = re.sub(r'<(style|script)[^>]*>.*?</\1>', '', h, flags=re.S)
    h = re.sub(r'<figcaption[^>]*>.*?</figcaption>', '', h, flags=re.S)
    h = re.sub(r'</?figure[^>]*>', '', h)
    h = re.sub(r'<img[^>]*>', '', h)
    h = re.sub(r'</?(div|span|section|article|font|center|mark|tbody|thead)[^>]*>', '', h)
    # strip attributes except a href, td/th colspan/rowspan
    def attrs(m):
        tag, rest = m.group(1), m.group(2)
        keep = []
        if tag == 'a':
            hm = re.search(r'href="([^"]+)"', rest)
            if hm: keep.append(f'href="{hm.group(1)}"')
        if tag in ('td', 'th'):
            for a in ('colspan', 'rowspan'):
                am = re.search(a + r'="(\d+)"', rest)
                if am: keep.append(f'{a}="{am.group(1)}"')
        return '<' + tag + (' ' + ' '.join(keep) if keep else '') + '>'
    h = re.sub(r'<([a-z0-9]+)(\s[^>]*)>', attrs, h)
    h = re.sub(r'<hr[^>]*>', '<hr>', h)
    h = re.sub(r'<p>\s*(&nbsp;|\s)*</p>', '', h)
    h = re.sub(r'<br\s*/?>', '<br>', h)
    h = re.sub(r'\n\s*\n+', '\n', h)
    return h.strip()


def lines_html(txt):
    items = [l.strip(' .·•*\t') for l in txt.split('\n') if l.strip(' .·•*\t')]
    return items


def strip(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))).strip()


# ---------------- tours ----------------
tours = [
    dict(key='tour_package-359', slug='sundarban-tour-cruising', category='domestic', destination='sundarbans',
         title_bn='সুন্দরবন ট্যুর (ক্রুজিং)', title_en='Sundarban Tour (Cruising)',
         duration_bn='২ রাত ৩ দিন', duration_en='2 Nights 3 Days', location_bn='সুন্দরবন (খুলনা ⇄ খুলনা)', location_en='Sundarbans (Khulna to Khulna)',
         price_from=8000, currency='BDT', price_note_bn='জনপ্রতি, খুলনা থেকে শুরু', price_note_en='Per person, from Khulna',
         highlights_bn='সুন্দরবনের মনোমুগ্ধকর নদী ও বনভূমি ভ্রমণ\nআরামদায়ক শীপে থাকা\nনির্ধারিত সময়সূচি অনুযায়ী বন ভ্রমণ ও দর্শনীয় স্থান পরিদর্শন\nখাবার ও অন্যান্য প্রয়োজনীয় সুবিধা (প্যাকেজ অনুযায়ী)',
         featured=1),
    dict(key='tour_package-357', slug='sreemangal-tour', category='domestic', destination='sreemangal',
         title_bn='শ্রীমঙ্গল ট্যুর', title_en='Sreemangal Tour',
         duration_bn='২ রাত ৩ দিন', duration_en='2 Nights 3 Days', location_bn='শ্রীমঙ্গল, মৌলভীবাজার', location_en='Sreemangal, Moulvibazar',
         price_from=7999, currency='BDT', price_note_bn='জনপ্রতি (৪ জন, প্যাকেজ–১)', price_note_en='Per person (4 travellers, Package 1)',
         inclusions_bn='ঢাকা – শ্রীমঙ্গল – ঢাকা নন-এসি বাস\nরিসোর্টে এসি রুম\n৭ বেলা খাবার\nশ্রীমঙ্গলে ২ রাত থাকা\nরিজার্ভ সিএনজি',
         featured=1),
    dict(key='tour_package-331', slug='sajek-trip-every-thursday', category='domestic', destination='sajek-valley',
         title_bn='সাজেক ট্রিপ (প্রতি বৃহস্পতিবার)', title_en='Sajek Trip (Every Thursday)',
         duration_bn='৩ রাত ২ দিন', duration_en='3 Nights 2 Days', location_bn='সাজেক ভ্যালি, রাঙ্গামাটি', location_en='Sajek Valley, Rangamati',
         price_from=6000, currency='BDT', price_note_bn='জনপ্রতি (৪ জন, প্যাকেজ–০১)', price_note_en='Per person (4 travellers, Package 01)',
         inclusions_bn='ঢাকা – খাগড়াছড়ি – ঢাকা নন-এসি বাস টিকেট\n২ দিনের জন্য শেয়ারড চাঁদের গাড়ি (রিজার্ভ)\n৬ বেলা খাবার\nসাজেকে ১ রাত থাকা\nসকল এন্ট্রি ফি\nঅভিজ্ঞ ও শিক্ষিত ট্যুর হোস্ট\nখাগড়াছড়িতে ফ্রেশ হওয়ার জন্য রুম সুবিধা',
         featured=1),
    dict(key='tour_package-252', slug='padma-mawa-river-cruising-day-long', category='domestic', destination='padma-river',
         title_bn='পদ্মা (মাওয়া) রিভার ক্রুজিং – ডে লং', title_en='Padma (Mawa) River Cruising – Day Long',
         duration_bn='সকাল ৯:৩০ – সন্ধ্যা ৭:৩০', duration_en='9:30 AM to 7:30 PM', location_bn='মাওয়া (পুরাতন ফেরি ঘাট)', location_en='Mawa (Old Ferry Ghat)',
         price_from=2100, currency='BDT', price_note_bn='জনপ্রতি, ডে লং', price_note_en='Per person, day long',
         featured=1, gallery=[p['path'] for p in padma]),
]
for t in tours:
    t['content_bn'] = clean(c[t['key']]['content_html'])
    t['cover_image'] = img(t['key'])
    t['original_url'] = c[t['key']]['link']

# ---------------- events ----------------
def ev(key, slug, cat, title_bn, title_en, start, end, dur_bn, dur_en, loc_bn, loc_en, price, cur='BDT', lang='en', note=None):
    d = dict(key=key, slug=slug, category=cat, title_bn=title_bn, title_en=title_en, start_at=start, end_at=end,
             duration_bn=dur_bn, duration_en=dur_en, location_bn=loc_bn, location_en=loc_en, price_from=price, currency=cur,
             cover_image=img(key), original_url=c[key]['link'])
    d['content_' + lang] = clean(c[key]['content_html'])
    if note: d['audit_note'] = note
    return d

events = [
    ev('event-344', 'eid-special-sreemangal-trip', 'domestic', 'ঈদ স্পেশাল শ্রীমঙ্গল ট্যুর', 'Eid Special Sreemangal Tour', '2026-03-22 09:00:00', '2026-03-23 23:30:00', '১ রাত ২ দিন', '1 Night 2 Days', 'শ্রীমঙ্গল', 'Sreemangal', 4500,
       note='Live site lists end as 23 Feb 2026 (before the 22 Mar start). Corrected to 23 Mar 2026; confirm with the business.'),
    ev('event-341', 'eid-special-sylhet-trip', 'domestic', 'ঈদ স্পেশাল সিলেট ট্রিপ', 'Eid Special Sylhet Trip', '2026-03-22 22:53:00', '2026-03-25 07:00:00', '৩ রাত ২ দিন', '3 Nights 2 Days', 'সিলেট', 'Sylhet', 4500),
    ev('event-339', 'eid-special-bandarban-tour-relax-trip', 'domestic', 'ঈদ স্পেশাল বান্দরবান ট্যুর (রিল্যাক্স ট্রিপ)', 'Eid Special Bandarban Tour (Relax Trip)', '2026-03-22 22:00:00', '2026-03-25 07:30:00', '৩ রাত ২ দিন', '3 Nights 2 Days', 'বান্দরবান', 'Bandarban', 6500),
    ev('event-335', 'eid-special-coxs-bazar-tour', 'domestic', 'ঈদ স্পেশাল কক্সবাজার ট্যুর', "Eid Special Cox's Bazar Tour", '2026-03-22 22:00:00', '2026-03-25 07:30:00', '৩ রাত ২ দিন', '3 Nights 2 Days', 'কক্সবাজার', "Cox's Bazar", 4200),
    ev('event-329', 'eid-special-sajek-trip-4n-3d-2', 'domestic', 'ঈদ স্পেশাল সাজেক ট্রিপ (৪ রাত ৩ দিন) – ২১ মার্চ', 'Eid Special Sajek Trip (4N-3D) – 21 March', '2026-03-21 22:00:00', '2026-03-25 19:00:00', '৪ রাত ৩ দিন', '4 Nights 3 Days', 'সাজেক ভ্যালি', 'Sajek Valley', 12000, lang='bn'),
    ev('event-327', 'eid-special-sajek-trip-4n-3d', 'domestic', 'ঈদ স্পেশাল সাজেক ট্রিপ (৪ রাত ৩ দিন) – ২২ মার্চ', 'Eid Special Sajek Trip (4N-3D) – 22 March', '2026-03-22 22:00:00', '2026-03-26 19:00:00', '৪ রাত ৩ দিন', '4 Nights 3 Days', 'সাজেক ভ্যালি', 'Sajek Valley', 12000, lang='bn'),
    ev('event-323', 'eid-special-sajek-trip-3n-2d-2', 'domestic', 'ঈদ স্পেশাল সাজেক ট্রিপ (৩ রাত ২ দিন) – ২২ মার্চ', 'Eid Special Sajek Trip (3N-2D) – 22 March', '2026-03-22 22:00:00', '2026-03-25 07:00:00', '৩ রাত ২ দিন', '3 Nights 2 Days', 'সাজেক ভ্যালি', 'Sajek Valley', 7500, lang='bn'),
    ev('event-319', 'eid-special-sajek-trip-3n-2d', 'domestic', 'ঈদ স্পেশাল সাজেক ট্রিপ (৩ রাত ২ দিন) – ২১ মার্চ', 'Eid Special Sajek Trip (3N-2D) – 21 March', '2026-03-21 22:00:00', '2026-03-24 07:00:00', '৩ রাত ২ দিন', '3 Nights 2 Days', 'সাজেক ভ্যালি', 'Sajek Valley', 7500, lang='bn'),
    ev('event-317', 'eid-special-sajek-trip-dhaka-to-dhaka', 'domestic', 'ঈদ স্পেশাল সাজেক ট্রিপ (৪ রাত ৩ দিন) – ২৫ মার্চ', 'Eid Special Sajek Trip (4N-3D) – 25 March', '2026-03-25 22:00:00', '2026-03-29 07:00:00', '৪ রাত ৩ দিন', '4 Nights 3 Days', 'সাজেক ভ্যালি', 'Sajek Valley', 10000, lang='bn'),
    ev('event-250', 'eid-special-malaysia-group-tour', 'international', 'ঈদ স্পেশাল মালয়েশিয়া গ্রুপ ট্যুর', 'Eid Special Malaysia Group Tour', '2026-03-21 10:00:00', '2026-03-24 18:00:00', '৩ রাত ৪ দিন', '3 Nights 4 Days', 'কুয়ালালামপুর ও গেন্টিং হাইল্যান্ডস', 'Kuala Lumpur & Genting Highlands', 64500),
    ev('event-248', 'annapurna-base-camp-abc-trek', 'international', 'অন্নপূর্ণা বেস ক্যাম্প (ABC) ট্রেক', 'Annapurna Base Camp (ABC) Trek', '2026-03-21 09:00:00', '2026-03-29 17:00:00', '৮ রাত ৯ দিন', '8 Nights 9 Days', 'নেপাল', 'Nepal', 350, cur='USD'),
    ev('event-246', 'mustang-valley-nepal-tour', 'international', 'মুস্তাং ভ্যালি (নেপাল) ট্যুর', 'Mustang Valley (Nepal) Tour', '2026-03-22 21:00:00', '2026-03-27 17:00:00', '৫ রাত ৬ দিন', '5 Nights 6 Days', 'লোয়ার মুস্তাং, নেপাল', 'Lower Mustang, Nepal', 300, cur='USD'),
    ev('event-242', 'eid-special-nepal-group-tour-2', 'international', 'ঈদ স্পেশাল নেপাল গ্রুপ ট্যুর (৫ রাত ৬ দিন)', 'Eid Special Nepal Group Tour (5N-6D)', '2026-03-24 00:00:00', '2026-03-29 00:00:00', '৫ রাত ৬ দিন', '5 Nights 6 Days', 'কাঠমান্ডু, পোখারা, নাগরকোট ও চন্দ্রগিরি', 'Kathmandu, Pokhara, Nagarkot & Chandragiri', 65500),
    ev('event-240', 'eid-special-nepal-group-tour', 'international', 'ঈদ স্পেশাল নেপাল গ্রুপ ট্যুর (৪ রাত ৫ দিন)', 'Eid Special Nepal Group Tour (4N-5D)', '2026-03-22 17:19:00', '2026-03-26 17:20:00', '৪ রাত ৫ দিন', '4 Nights 5 Days', 'কাঠমান্ডু, পোখারা ও চন্দ্রগিরি', 'Kathmandu, Pokhara & Chandragiri', 59500),
]

# ---------------- visas ----------------
visa_meta = {
    'visa_service-238': ('nepal-on-arrival-form', 'নেপাল', 'Nepal', 'নেপাল অন-অ্যারাইভাল ফর্ম', 'Nepal On-Arrival Form', '০১ দিন', '01 day', 700),
    'visa_service-234': ('philippine-tourist-visa', 'ফিলিপাইন', 'Philippines', 'ফিলিপাইন ট্যুরিস্ট ভিসা', 'Philippine Tourist Visa', 'আনুমানিক ১০–১৪ কর্মদিবস', 'Approx. 10–14 working days', 4500),
    'visa_service-232': ('malaysia-tourist-e-visa', 'মালয়েশিয়া', 'Malaysia', 'মালয়েশিয়া ট্যুরিস্ট ই-ভিসা', 'Malaysia Tourist e-Visa', 'আনুমানিক ০৭–১০ কর্মদিবস', 'Approx. 07–10 working days', 5500),
    'visa_service-230': ('sri-lanka-eta', 'শ্রীলঙ্কা', 'Sri Lanka', 'শ্রীলঙ্কা ইটিএ', 'Sri Lanka ETA', '৩ কর্মদিবস', '3 working days', 3500),
    'visa_service-228': ('singapore-tourist-e-visa', 'সিঙ্গাপুর', 'Singapore', 'সিঙ্গাপুর ট্যুরিস্ট ই-ভিসা', 'Singapore Tourist e-Visa', 'আনুমানিক ১০–১৫ কর্মদিবস', 'Approx. 10–15 working days', 7500),
    'visa_service-226': ('thailand-tourist-e-visa', 'থাইল্যান্ড', 'Thailand', 'থাইল্যান্ড ট্যুরিস্ট ই-ভিসা', 'Thailand Tourist e-Visa', 'আনুমানিক ৩৫–৪০ কর্মদিবস', 'Approx. 35–40 working days', 6500),
    'visa_service-224': ('china-tourist-visa', 'চীন', 'China', 'চায়না ট্যুরিস্ট ভিসা', 'China Tourist Visa', 'আনুমানিক ১৫ কর্মদিবস', 'Approx. 15 working days', 13500),
    'visa_service-223': ('indonesia-tourist-visa', 'ইন্দোনেশিয়া', 'Indonesia', 'ইন্দোনেশিয়া ট্যুরিস্ট ভিসা', 'Indonesia Tourist Visa', '১৫–২০ কর্মদিবস', '15–20 working days', 16000),
}
visas = []
for k, (slug, cbn, cen, tbn, ten, pbn, pen, fee) in visa_meta.items():
    t = c[k]['page_text']
    req = t.split('Required Documents', 1)[1].split('ভিসা ফী', 1)[0]
    # group lines: sub-headings end with ':' ; keep simple list
    items = [l.strip(' .·•\t').strip() for l in req.split('\n')]
    items = [i for i in items if i]
    merged = []
    for i in items:
        if merged and (i.startswith('(') and not merged[-1].endswith(':')):
            merged[-1] += ' ' + i
        else:
            merged.append(i)
    h = '<ul>' + ''.join(
        f'<li><strong>{html.escape(i.lstrip("* "))}</strong></li>' if i.endswith(':') or i.startswith('***') else f'<li>{html.escape(i.lstrip("* "))}</li>'
        for i in merged) + '</ul>'
    visas.append(dict(key=k, slug=slug, country_bn=cbn, country_en=cen, title_bn=tbn, title_en=ten,
                      processing_time_bn=pbn, processing_time_en=pen, fee=fee, currency='BDT',
                      requirements_en=h, cover_image=img(k), original_url=c[k]['link'], featured=1 if slug in ('malaysia-tourist-e-visa', 'thailand-tourist-e-visa', 'singapore-tourist-e-visa', 'sri-lanka-eta') else 0))

# ---------------- properties ----------------
properties = [
    dict(key='property-312', slug='water-inn-luxury-ac-houseboat', type='houseboat', name_bn='ওয়াটার ইন – লাক্সারি এসি হাউজবোট', name_en='Water Inn – A Luxury AC Houseboat',
         location_bn='টাঙ্গুয়ার হাওর ও মাওয়া', location_en='Tanguar Haor & Mawa', price_from=2100, price_note_bn='জনপ্রতি, ডে লং (মাওয়া)', price_note_en='Per person, day long (Mawa)',
         check_in='9:30 AM', check_out='7:00 PM', rooms=12, max_guests=100,
         facts=[['বেড টাইপ', 'Bed types', 'Couple, Family & Triple'], ['বোটের দৈর্ঘ্য', 'Boat length', '99 ft'], ['ক্যাবিন', 'Cabins', '10 AC + 2 non-AC, attached bathrooms']],
         featured=1),
    dict(key='property-314', slug='joler-gaan-rhythmic-houseboat', type='houseboat', name_bn='জলের গান – এ রিদমিক হাউজবোট', name_en='Joler Gaan – A Rhythmic Houseboat',
         location_bn='টাঙ্গুয়ার হাওর ও মাওয়া', location_en='Tanguar Haor & Mawa', price_from=2100, price_note_bn='জনপ্রতি, ডে লং (মাওয়া)', price_note_en='Per person, day long (Mawa)',
         check_in='9:30 AM', check_out='7:00 PM', rooms=7, max_guests=60,
         facts=[['বেড টাইপ', 'Bed types', 'King size bed'], ['বোটের দৈর্ঘ্য', 'Boat length', '90 ft']], featured=1),
    dict(key='property-333', slug='sailor-beach-retreat', type='resort', name_bn='সেইলর বিচ রিট্রিট', name_en='Sailor Beach Retreat',
         location_bn='পাটুয়ারটেক, কক্সবাজার', location_en="Patuartek, Cox's Bazar", price_from=3100, price_note_bn='প্রতি রাত', price_note_en='Per night',
         check_in='1:00 PM', check_out='11:00 AM', rooms=16, max_guests=46,
         facts=[['বেড টাইপ', 'Bed types', 'Couple bed, family bed & bunker'], ['ওয়াইফাই', 'Wi-Fi', 'Yes'], ['সী-বিচ', 'Sea beach', 'Yes']], featured=1),
    dict(key='property-211', slug='sailor-beach-resort-coxs-bazar', type='resort', name_bn='সেইলর বিচ রিসোর্ট, কক্সবাজার', name_en="Sailor Beach Resort, Cox's Bazar",
         location_bn='সুগন্ধা, কক্সবাজার', location_en="Sugandha, Cox's Bazar", price_from=2600, price_note_bn='প্রতি রাত থেকে শুরু; সিজনাল অফার অনুযায়ী পরিবর্তনশীল', price_note_en='Per night, from; seasonal discount offers apply',
         check_in='1:00 PM', check_out='11:00 AM', rooms=None, max_guests=None,
         facts=[['ওয়াইফাই', 'Wi-Fi', 'Yes'], ['সী-বিচ', 'Sea beach', 'Yes']], featured=1),
    dict(key='property-378', slug='tulip-garden-resort-sajek', type='resort', name_bn='টিউলিপ গার্ডেন রিসোর্ট, সাজেক', name_en='Tulip Garden Resort, Sajek',
         location_bn='সাজেক', location_en='Sajek', price_from=6500, price_note_bn='প্রতি রাত', price_note_en='Per night',
         check_in='12:00 PM', check_out='10:00 AM', rooms=5, max_guests=None,
         amenities_en='Complimentary breakfast\n2 litres of mineral water\nToothbrush\nToothpaste\nTissue\nSoap\nShampoo\nShower gel',
         facts=[['ধরন', 'Type', 'Eco resort']], featured=1,
         audit_note='Live room listing contains lorem-ipsum placeholder text ("Aliquip recusandae", 22 guests, BDT 702). Not migrated.'),
]
for p in properties:
    p['content_en'] = clean(c[p['key']]['content_html'])
    p['cover_image'] = img(p['key'])
    p['original_url'] = c[p['key']]['link']

# ---------------- blog ----------------
blogs = [
    dict(key='travel_blog-353', slug='essential-travel-tips', category='travel-tips', title_bn='ভ্রমণের জন্য কিছু প্রয়োজনীয় পরামর্শ', title_en='Essential Travel Tips',
         status='published', published_at='2026-02-15 10:00:00'),
    dict(key='travel_blog-121', slug='motion-sickness-while-travelling', category='travel-tips', title_bn='ভ্রমণে বমির সমস্যা হলে করণীয়', title_en='What to Do About Motion Sickness While Travelling',
         status='draft', published_at='2026-02-10 10:00:00', audit_note='No body text on the live site. Imported as draft.'),
    dict(key='travel_blog-119', slug='tanguar-haor-houseboat-list', category='travellers-blog', title_bn='টাঙ্গুয়ার হাওরের হাউজবোট-এর তালিকা ও বুকিং নাম্বার', title_en='Tanguar Haor Houseboat List and Booking Numbers',
         status='draft', published_at='2026-02-10 10:00:00', audit_note='No body text on the live site. Imported as draft.'),
]
for b in blogs:
    b['content_bn'] = clean(c[b['key']]['content_html'])
    b['cover_image'] = img(b['key'])
    b['excerpt_bn'] = strip(b['content_bn'])[:180]
    b['original_url'] = c[b['key']]['link']

testimonials = [
    dict(quote_bn='ভ্রমণচক্র এর সাথে আমাদের প্রথম ট্যুর ছিলো সাজেক ভ্যালিতে। ওনারা খুব গুছিয়ে ট্যুর টা সম্পন্ন করেছেন।', tour_label='সাজেক ভ্যালি'),
    dict(quote_bn='ট্রাভেল গ্রুপের সাথে ভ্রমনের প্রথম অভিজ্ঞতা খুবই ভালো হয়েছে। ভ্রমণচক্র টিমের সার্বিক সহযোগিতা এবং আন্তরিকতা সত্যিই প্রশংসনীয়।', tour_label=None),
    dict(quote_bn='ধন্যবাদ ভ্রমণচক্রকে এতো সুন্দরভাবে ট্যুরের সকল এ্যারেঞ্জমেন্টের জন্য। ইনশাল্লাহ আগামীতে ভ্রমণচক্রের সাথে আরও ট্যুর দেয়ার ইচ্ছে আছে।', tour_label=None),
]

hero = [
    dict(title_bn='টাঙ্গুয়ার হাওর', title_en='Tanguar Haor', image=imap['https://vromonchokro.com/wp-content/uploads/2026/02/tanguar-haor7.jpg']['path']),
    dict(title_bn='সাজেক ভ্যালি', title_en='Sajek Valley', image=imap['https://vromonchokro.com/wp-content/uploads/2026/02/sajek-1.jpg']['path']),
    dict(title_bn='বান্দরবান', title_en='Bandarban', image=imap['https://vromonchokro.com/wp-content/uploads/2026/02/Bandarban-Hill-Tracts.webp']['path']),
    dict(title_bn='কক্সবাজার', title_en="Cox's Bazar", image=imap['https://vromonchokro.com/wp-content/uploads/2026/02/hero-coxs-bazar.jpg']['path']),
]

about = c['pages-130']['page_text']
terms_html = clean(c['pages-162']['content_html'])

json.dump(dict(tours=tours, events=events, visas=visas, properties=properties, blogs=blogs, testimonials=testimonials,
               hero=hero, terms_html=terms_html, about_text=about),
          open(OUT + 'content.json', 'w'), ensure_ascii=False, indent=1)
print('ok', len(tours), len(events), len(visas), len(properties), len(blogs))
print(visas[2]['requirements_en'][:600])
print(tours[1]['content_bn'][:800])
