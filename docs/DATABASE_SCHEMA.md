# Database schema

MySQL 8 / MariaDB 10.6+, InnoDB, `utf8mb4_unicode_ci`. Source of truth: `database/migrations/` (applied in order by `npm run db:migrate`, tracked in `schema_migrations`). `database/schema.sql` is the same schema as one file for phpMyAdmin import.

The app talks to MySQL with `mysql2/promise` and plain parameterized SQL in small repository modules (`src/lib/repos/content.ts`, `src/lib/server/*`). Drizzle was considered and not used: the schema is managed as SQL migrations Hostinger staff can read, and a generic config-driven CMS (`src/lib/admin/resources.ts`) needs dynamic column lists that an ORM would only wrap. Connection settings: pool size from `DB_POOL_SIZE`, `dateStrings: true`, session time zone `+06:00` (Asia/Dhaka) on every connection.

## Conventions

- **Bilingual columns:** `<field>_bn` and `<field>_en`. English is the default site language; empty English falls back to Bengali with a "translation pending" note, so fill `_en` fields first.
- **Publishing:** content tables have `status ENUM('draft','published','scheduled','archived')` and `publish_at`. Public queries show `published`, or `scheduled` once `publish_at <= NOW()`. No cron job is needed.
- **SEO:** `seo_title_bn/en`, `seo_description_bn/en`, `og_image` on every public content type.
- **Ordering:** `sort_order` (lower first), edited with up/down controls in the admin.
- **Audit:** `created_by`, `updated_by` (FK `users`, `ON DELETE SET NULL`), `created_at`, `updated_at`.
- **JSON in LONGTEXT:** `gallery` (array of image paths), `itinerary` (`[{title_bn,title_en,body_bn,body_en}]`), `facts` (`[{label_bn,label_en,value}]`), `settings.setting_value`.
- **Money:** `DECIMAL(12,2)` plus `currency CHAR(3)` (`BDT` default, `USD` where the old site priced in dollars). `NULL` price means "price on request".

## Tables

### Content
| Table | Purpose | Notable columns |
| --- | --- | --- |
| `destinations` | Places (Bangladesh and abroad) | `region` domestic/international, `country_*`, `summary_*`, `description_*` |
| `tours` | Tour packages | `category` domestic/international/offbeat, `destination_id`, `duration_*`, `location_*`, `price_from`, `highlights_*`, `inclusions_*`, `exclusions_*` (one item per line), `itinerary`, `gallery`, `is_featured` |
| `events` | Dated group trips | `start_at`, `end_at` (an event is upcoming while `COALESCE(end_at,start_at) >= NOW()`), `booking_open`, `category` |
| `visas` | Visa services | `country_*`, `processing_time_*`, `fee`, `requirements_*` |
| `properties` | Resorts and houseboats | `type` resort/houseboat, `check_in/out`, `rooms`, `max_guests`, `amenities_*`, `facts`, `gallery` |
| `blog_categories`, `blog_posts` | Blog | `category_id`, `excerpt_*`, `content_*`, `author_name`, `tags`, `published_at` (set on first publish) |
| `pages` | About, terms, privacy | `slug` unique |
| `testimonials` | Guest quotes | `name` (optional; only with consent), `quote_*`, `rating` |
| `faqs` | FAQ | `question_*`, `answer_*`, `category` |
| `gallery_items` | Photos and reels | `kind` photo/reel, `image`, `video_url`, `album` |
| `hero_slides` | Home hero | `title_*`, `subtitle_*`, `image`, `link_url` |
| `home_sections` | Homepage builder | `section_key` (fixed set), `sort_order`, `is_visible`, headings, button, `max_items` |
| `menu_items` | Header and footer menus | `location`, `parent_id` (header dropdowns), `label_*`, `url`, `open_new_tab` |
| `page_seo` | SEO for listing pages | `page_key` unique (home, tours, events …) |
| `media` | Uploaded files | `path` (`/uploads/YYYY/MM/name.webp`), `mime`, `size_bytes`, `width`, `height`, `alt_*`, `folder` |
| `settings` | Site settings as JSON per key | keys: `business`, `social`, `seo`, `announcement`, `footer`, `stats`, `integrations` |
| `redirects` | 301/302 from old URLs | `from_path` unique, `to_path`, `status_code`, `hits`, `is_active` |

### Customers
| Table | Purpose |
| --- | --- |
| `enquiries` | Booking/custom/visa/property enquiries. `reference` unique (`VC-YYMMDD-XXXX`), `kind`, `item_type`/`item_id`/`item_title` (snapshot), guest contact, `travel_date`, `adults`, `children`, `infants` (air tickets, under 2), `message`, `status` new/contacted/follow_up/confirmed/cancelled, `assigned_to`, `locale`, `ip`, `user_agent` |
| `enquiry_notes` | Internal notes and status-change history per enquiry |
| `contact_messages` | Contact form, `is_read` |
| `newsletter_subscribers` | `email` unique, `status` active/unsubscribed |

### Security
| Table | Purpose |
| --- | --- |
| `users` | `email` unique, `password_hash` (bcrypt), `role`, `is_active`, `failed_logins`, `locked_until`, `last_login_at` |
| `sessions` | `id` = SHA-256 of the cookie token, `csrf_token`, `expires_at`, `last_seen_at` (FK cascade on user delete) |
| `login_attempts` | Throttling and audit, pruned after 30 days |
| `activity_logs` | Who did what, when, from which IP |
| `schema_migrations` | Applied migration files |

## Adding a change

Create `database/migrations/002_<description>.sql` with additive statements (`ALTER TABLE … ADD COLUMN …`), run `npm run db:migrate`, and update `database/schema.sql` to match. Never edit a migration that has already run on production.

## Seed data

`database/seed.sql` is generated by `npm run db:build-seed` from `database/seed-data/*.json` (content curated from the old WordPress site). It uses `INSERT IGNORE` and "insert only if empty" guards, so re-running it never duplicates or overwrites admin edits.
