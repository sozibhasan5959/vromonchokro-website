# URL redirect map

The old site (WordPress, custom "vromonchokro" theme) used WordPress custom post types and Bengali slugs. The new site uses short English slugs. Every old URL that was found during the content audit is redirected permanently, so existing Google rankings and shared links keep working.

Redirects are handled in three layers:

1. **Pattern rules** in `next.config.ts` (308, which search engines treat like 301):

| Old pattern | New |
| --- | --- |
| `/tour-packages/:slug` | `/tours/:slug` |
| `/visa-services/:slug` | `/visa/:slug` |
| `/wp-admin/*` | `/admin` (temporary) |
| `/wp-login.php` | `/admin/login` (temporary) |

2. **The `redirects` table**, editable at Admin > Site > Redirects. Any request that matches no page is looked up here before showing the 404 page; hits are counted. Seeded entries:

| Old path | New path | Code |
| --- | --- | --- |
| `/tour-packages` | `/tours` | 301 |
| `/tour-package-category/domestic` | `/domestic-tours` | 301 |
| `/tour-package-category/international` | `/international-tours` | 301 |
| `/tour-package-category/off-beat` | `/offbeat-tours` | 301 |
| `/event-category/domestic_event` | `/events?category=domestic` | 301 |
| `/event-category/international_event` | `/events?category=international` | 301 |
| `/আমাদের-ইভেন্টস` | `/events` | 301 |
| `/visa-services` | `/visa` | 301 |
| `/property-category/resorts` | `/resorts` | 301 |
| `/property-category/house-boats` | `/houseboats` | 301 |
| `/properties/water-inn-a-luxury-ac-houseboat` | `/houseboats/water-inn-luxury-ac-houseboat` | 301 |
| `/properties/জলের-গান-a-rythmic-houseboat` | `/houseboats/joler-gaan-rhythmic-houseboat` | 301 |
| `/properties/sailor-beach-retreat` | `/resorts/sailor-beach-retreat` | 301 |
| `/properties/sailor-beach-resort-coxs-bazar` | `/resorts/sailor-beach-resort-coxs-bazar` | 301 |
| `/properties/tulip-garden-resort-saje` | `/resorts/tulip-garden-resort-sajek` | 301 |
| `/travel-blog` | `/blog` | 301 |
| `/travel-blog/ভ্রমণের-জন্য-কিছু-প্রয়ো` | `/blog/essential-travel-tips` | 301 |
| `/travel-blog/ভ্রমণে-বমির-সমস্যা-হলে-কর` | `/blog/motion-sickness-while-travelling` | 301 |
| `/travel-blog/টাঙ্গুয়ার-হাওরের-হাউজবো` | `/blog/tanguar-haor-houseboat-list` | 301 |
| `/about-us` | `/about` | 301 |
| `/contact-us` | `/contact` | 301 |
| `/tour-packages/sundarban-tour-cruising` | `/tours/sundarban-tour-cruising` | 301 |
| `/tour-packages/sreemangal-tour` | `/tours/sreemangal-tour` | 301 |
| `/tour-packages/sajek-trip-every-thursday` | `/tours/sajek-trip-every-thursday` | 301 |
| `/tour-packages/padma-mawa-river-cruising-day-long` | `/tours/padma-mawa-river-cruising-day-long` | 301 |
| `/visa-services/nepal-on-arrival-form` | `/visa/nepal-on-arrival-form` | 301 |
| `/visa-services/philippine-tourist-visa` | `/visa/philippine-tourist-visa` | 301 |
| `/visa-services/malaysia-tourist-e-visa` | `/visa/malaysia-tourist-e-visa` | 301 |
| `/visa-services/sri-lanka-eta` | `/visa/sri-lanka-eta` | 301 |
| `/visa-services/singapore-tourist-e-visa` | `/visa/singapore-tourist-e-visa` | 301 |
| `/visa-services/thailand-tourist-e-visa` | `/visa/thailand-tourist-e-visa` | 301 |
| `/visa-services/china-tourist-visa` | `/visa/china-tourist-visa` | 301 |
| `/visa-services/indonesia-tourist-visa` | `/visa/indonesia-tourist-visa` | 301 |

Bengali paths are matched after URL-decoding and Unicode normalisation, so the percent-encoded links Google indexed resolve correctly. Paths that WordPress truncated (e.g. `/properties/tulip-garden-resort-saje`) are mapped exactly as they appeared on the live site.

3. **Language prefix:** `/bn/...` redirects to the unprefixed URL (Bengali is the default). English lives under `/en/...`.

## New URL structure

| Content | Bengali (default) | English |
| --- | --- | --- |
| Home | `/` | `/en` |
| All tours / by type | `/tours`, `/domestic-tours`, `/international-tours`, `/offbeat-tours` | `/en/...` |
| Tour | `/tours/<slug>` | `/en/tours/<slug>` |
| Events | `/events`, `/events/<slug>` | `/en/...` |
| Visa | `/visa`, `/visa/<slug>` | `/en/...` |
| Resorts / houseboats | `/resorts/<slug>`, `/houseboats/<slug>` | `/en/...` |
| Destinations | `/destinations/<slug>` | `/en/...` |
| Blog | `/blog`, `/blog/<slug>` | `/en/...` |
| Pages | `/about`, `/contact`, `/faq`, `/plan-trip`, `/privacy-policy`, `/terms`, `/search` | `/en/...` |

## After launch

- Watch Search Console > Pages > "Not found (404)" for old URLs that were not found during the audit and add them under Admin > Redirects.
- Keep the redirects for at least a year.
