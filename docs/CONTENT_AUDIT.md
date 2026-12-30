# Content audit (old vromonchokro.com)

Audit of the live site, done through the WordPress REST API and the rendered pages. The existing site was treated as the source of truth: nothing below was invented, and anything unclear is listed under "Needs client confirmation".

## Platform found

- WordPress with a custom theme ("vromonchokro", credited to Mathmozo IT), Contact Form 7.
- Custom post types: `tour_package`, `event`, `visa_service`, `property`, `travel_blog`, `testimonial`, `home_slider`.

## What was migrated

| Content | Count | Notes |
| --- | --- | --- |
| Tour packages | 4 | Sundarban cruising, Sreemangal, Sajek (every Thursday), Padma/Mawa day-long river cruise. Prices and durations as published. The Sreemangal price table was preserved. |
| Events | 14 | All are Eid (March 2026) trips that have already ended. Imported with `booking_open = 0`; the site lists them under "Past events" and shows "no upcoming events" until new ones are added. |
| Visa services | 8 | Nepal on-arrival form, Philippines, Malaysia e-visa, Sri Lanka ETA, Singapore e-visa, Thailand e-visa, China, Indonesia. |
| Properties | 5 | 2 houseboats (Water Inn, Joler Gaan), 3 resorts (Sailor Beach Retreat, Sailor Beach Resort, Tulip Garden). |
| Destinations | 13 | Derived from the tours, events and properties. |
| Blog | 3 posts, 2 categories | 1 published. 2 had empty bodies on the old site and were imported as **drafts**. |
| Testimonials | 3 | Quotes only; the old site shows no names. |
| Hero slides | 4 | |
| Gallery | 28 photos | Padma cruise photos. Flyers, bathroom shots and a duplicate were left out. |
| FAQ | 8 | Written from the answers in the old terms and conditions, not invented. |
| Pages | About (bn/en), Terms (bn), Privacy (bn/en) | |
| Images | 36 + Padma set | Converted to WebP, max 1600 px, about 6.6 MB total, in `public/seed/`. |
| Redirects | 33 + pattern rules | See URL_REDIRECT_MAP.md. |

## Business details (from the site, editable in Admin > Settings)

- Address: Suite #203, Level #02, 64/68, Eastern Commercial Complex, in front of Kamalapur Railway Station, Kamalapur, Motijheel, Dhaka-1000
- Phones: 01888001280, 01894442421 · WhatsApp +8801888001280
- Email: info@vromonchokro.com, sales@vromonchokro.com
- Hours: 10:00 AM – 6:00 PM (updated by the client) · Established 2017 · 3,500+ guests
- Facebook and Instagram links found; YouTube link was empty.

## Deliberately not migrated

- Tulip Garden resort room listing: placeholder (lorem ipsum) text on the old site.
- Houseboat photo galleries: the old site mixed photos of different boats and it was not possible to tell reliably which belongs to which. Cover images were kept; galleries can be added in the admin.
- Expired events are not shown as upcoming anywhere.

## Needs client confirmation

1. **Sreemangal Eid event end date:** the live site says 23 Feb, which is before its 21 Mar start. Seeded as 23 Mar 2026. Confirm or correct in Admin > Events.
2. **Testimonial names:** add guest names (with their consent) or keep them anonymous.
3. **Annapurna and Mustang** are priced in USD on the old site. Kept as USD; confirm whether to show BDT.
4. **High-resolution logo:** the only logo available is a 180×76 white PNG. Please supply the original vector (SVG/AI/PDF) for sharper display.
5. **Google Maps embed URL, GA4 ID and Search Console code** (not on the old site).
6. English translations: most content exists only in Bengali. The English site falls back to Bengali with a note until translations are entered.
7. Upcoming events and prices for the next season.
