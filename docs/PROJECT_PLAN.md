# Project plan: VromonChokro rebuild

## Goal

Replace the WordPress site at vromonchokro.com with a faster, bilingual (Bengali default, English secondary) travel site that the team runs entirely from its own admin panel, hosted on Hostinger with MySQL, without losing existing content or search rankings.

## Stack and why

| Choice | Reason |
| --- | --- |
| Next.js 15 (App Router), React 19, TypeScript | Server rendering for SEO, one codebase for site, admin and API, runs as a normal Node process on Hostinger. |
| Tailwind CSS v4 | Design tokens in CSS, small output. |
| MySQL via `mysql2/promise` | Hostinger's included database. Plain parameterized SQL and SQL migrations (no ORM, see DATABASE_SCHEMA.md). |
| Tiptap | Rich text editor for the admin. |
| sharp | Image optimisation on upload. |
| zod, sanitize-html, bcryptjs | Validation, XSS cleaning, password hashing. |
| Playwright | End-to-end tests. |

Not used, by requirement: Firebase, Supabase, Neon, MongoDB, Vercel storage, edge runtime, WebSockets, background workers. Scheduled publishing works by comparing `publish_at` with the current time on each request, so no cron is needed.

## Phases and status

| Phase | Scope | Status |
| --- | --- | --- |
| 1. Audit | Content, URLs and business details from the live site | Done (CONTENT_AUDIT.md) |
| 2. Design system | Palette, type, components | Done (DESIGN_SYSTEM.md) |
| 3. Data layer | Schema, migrations, seed from the old site, repositories, caching | Done (DATABASE_SCHEMA.md) |
| 4. Public site | Home (builder-driven), tour listings and details, events, visa, resorts, houseboats, destinations, blog, about, contact, FAQ, plan-trip, search, privacy, terms, 404, bn/en | Done |
| 5. Admin | Auth, setup, dashboard, 17 content sections via one config-driven CRUD, media library, homepage builder, menus, SEO, redirects, settings | Done |
| 6. Bookings | Enquiry with reference, WhatsApp hand-off, status pipeline, notes, assignment, CSV; contact inbox; newsletter | Done |
| 7. SEO & security | Metadata, hreflang, JSON-LD, sitemap, robots, redirects, CSP and headers, rate limits, audit log | Done (SECURITY.md, URL_REDIRECT_MAP.md) |
| 8. Testing | 44 Playwright tests at five widths, typecheck, lint, production build | Done (TESTING.md) |
| 9. Deployment docs | Hostinger guide, backups | Done (DEPLOY_HOSTINGER.md, BACKUP_RESTORE.md). Actual deployment is for the client/agency to do on staging first. |

## Admin modules

Dashboard · Bookings & enquiries · Contact messages · Newsletter · Tour packages · Events · Destinations · Visa services · Resorts · Houseboats · Blog posts · Blog categories · Pages · Homepage builder · Hero slides · Testimonials · FAQ · Gallery & reels · Media library · Settings (business, social, SEO & analytics, announcement, footer, trust numbers) · Menus (header and footer) · Page SEO · Redirects · Users & roles · Activity log · Backup & export · My account.

Every content type supports Bengali/English fields, draft/published/scheduled/archived, scheduled publishing, SEO title/description/share image, and ordering where it makes sense.

## Booking rules

- An enquiry is a request, never a confirmation. The site says so on the form and in the success message; staff confirm availability and price by phone/WhatsApp and then set the status.
- No payment system was built or faked. Online payment (e.g. SSLCommerz or bKash) can be added later as a separate module that attaches to an enquiry.

## Next steps (after handover)

1. Deploy to a staging subdomain on Hostinger and review with the client.
2. Resolve the items in CONTENT_AUDIT.md "Needs client confirmation".
3. Add upcoming events and English translations.
4. Go live: switch DNS, submit the sitemap, watch Search Console for 404s.

Possible later work: online payments, email notifications for new enquiries (needs SMTP credentials), two-factor login, a nonce-based CSP.
