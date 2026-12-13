# VromonChokro (ভ্রমণচক্র)

Bilingual travel website and admin CMS for vromonchokro.com. Next.js 15 + TypeScript + Tailwind + MySQL, built to run as a Node.js app on Hostinger.

- Public site in Bengali (default) and English: tours, events, visa services, resorts, houseboats, destinations, blog, booking enquiries.
- Admin at `/erp`: reservations (bookings, invoices, payments), content, media, homepage builder, menus, website text, SEO, redirects, enquiries pipeline, staff with PIN sign-in and roles, payment methods, activity log, backups.

## Quick start (development)

Requires Node 22 and a MySQL 8 / MariaDB database.

```bash
cp .env.example .env
```

Fill in the `DB_*` values and an `ADMIN_SETUP_TOKEN`, then:

```bash
npm ci
```

```bash
npm run db:setup
```

```bash
npm run dev
```

Open http://localhost:3000 for the site and http://localhost:3000/erp/setup to create the first admin account.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / server (`PORT` honoured) |
| `npm run typecheck` / `npm run lint` | Static checks |
| `npm run db:migrate` | Apply `database/migrations` (`-- --status` to list) |
| `npm run db:seed` | Load content migrated from the old site (idempotent) |
| `npm run db:setup` | Both of the above |
| `npm run db:build-seed` | Regenerate `database/seed.sql` from `database/seed-data/` |
| `npm run admin:create -- --email … --name …` | Create or reset an admin from the command line |
| `npm run test:e2e` | Playwright end-to-end tests (needs a running app) |

## Documentation

| Document | Contents |
| --- | --- |
| [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md) | Scope, stack, phases, next steps |
| [docs/CONTENT_AUDIT.md](docs/CONTENT_AUDIT.md) | What was migrated from the old site and what needs confirmation |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Colours, type, components |
| [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | Tables and conventions |
| [docs/URL_REDIRECT_MAP.md](docs/URL_REDIRECT_MAP.md) | Old WordPress URLs to new URLs |
| [docs/DEPLOY_HOSTINGER.md](docs/DEPLOY_HOSTINGER.md) | Step-by-step Hostinger deployment |
| [docs/SECURITY.md](docs/SECURITY.md) | Security controls and checklist |
| [docs/BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md) | Backups and restores |
| [docs/TESTING.md](docs/TESTING.md) | Test coverage and how to run it |
| [docs/BOOKINGS_PAYMENTS.md](docs/BOOKINGS_PAYMENTS.md) | Booking flow, invoices, payment gateways, staff roles |
| [docs/MEDIA_OFFERS_MEMORIES.md](docs/MEDIA_OFFERS_MEMORIES.md) | Offers & promo codes, featured video, guest memories, Cloudinary, expenses, customers |
| [docs/TEAM_TASKS.md](docs/TEAM_TASKS.md) | Team tasks, enquiry assignment, team status board, trip plan and PDF download |
| [docs/AVAILABILITY_SHEETS.md](docs/AVAILABILITY_SHEETS.md) | Room availability from partner Google Sheets, instant booking and payment, write-back |

## Project layout

```
src/app/[locale]/      public pages (English default, Bengali at /bn/...)
src/app/erp/         admin UI ((auth) login/setup, (panel) everything else)
src/app/api/           public form endpoints and admin API
src/components/        site/ and admin/ components
src/lib/               db, i18n, SEO, repositories, server-only auth/validation
database/              migrations, schema.sql, seed.sql, seed-data/
scripts/               migrate, seed, create-admin
tests/e2e/             Playwright tests
public/seed/           images migrated from the old site
```
