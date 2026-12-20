# Deploying to Hostinger

This app is a standard Next.js server (`next build` + `next start`) with a MySQL database. It uses no Vercel features, no edge runtime, no WebSockets and no background workers, so it runs on Hostinger's **Node.js Web App** hosting (Business / Cloud plans) or a Hostinger **VPS**.

> Do not point the live domain at this build until the client has reviewed a staging copy. Use a subdomain such as `new.vromonchokro.com` first.

## 1. What you need

| Item | Where |
| --- | --- |
| Node.js 22 LTS | hPanel > Websites > Node.js (select 22.x) |
| MySQL 8 / MariaDB 10.6+ database and user | hPanel > Databases > MySQL Databases |
| The GitHub repository | Connected in hPanel's Node.js app setup, or uploaded as a zip |
| A persistent folder for uploads | e.g. `/home/<user>/vromonchokro-uploads` (outside the app folder) |

## 2. Create the database

1. hPanel > Databases > MySQL Databases: create a database and a user with a strong generated password. Hostinger prefixes both names (e.g. `u123456_vromon`).
2. Note the host. On shared/cloud hosting the app connects to `localhost`. Do not assume the credentials used in development work here; they are different by design.

## 3. Environment variables

Set these in hPanel > Node.js app > Environment variables (or in a `.env` file on the server that is **never** committed). `.env.example` lists every variable.

| Variable | Example | Notes |
| --- | --- | --- |
| `DB_HOST` | `localhost` | |
| `DB_PORT` | `3306` | |
| `DB_USER` | `u123456_vromon` | |
| `DB_PASSWORD` | *(generated)* | Never put this in Git. |
| `DB_NAME` | `u123456_vromonchokro` | |
| `DB_SSL` | `false` | `true` only for a remote host that requires TLS. |
| `DB_POOL_SIZE` | `8` | Keep at or below your plan's connection limit. |
| `SITE_URL` | `https://vromonchokro.com` | No trailing slash. Used for canonical URLs, sitemap and the CSRF origin check. Use the staging URL while staging. |
| `ADMIN_SETUP_TOKEN` | *(48 random hex chars)* | Only for the first admin account. Remove after setup. |
| `UPLOAD_DIR` | `/home/<user>/vromonchokro-uploads` | Optional. Absolute path outside the app folder so redeploys never delete uploads. When unset (or set inside the app folder), the app uses `~/vromonchokro-data/uploads` automatically. |
| `PRIVATE_DIR` | `/home/<user>/vromonchokro-private` | Optional. Customer documents (passport copies etc.) are stored here, never under `/uploads`, and only logged-in staff can open them. Default: a `private-documents` folder next to `UPLOAD_DIR`. Keep it outside the app folder and outside `public_html`. |
| `UPLOAD_MAX_MB` | `25` | Largest photo upload in MB (photos are converted to WebP). Videos use Settings > Media. |
| `NODE_ENV` | `production` | Usually set by Hostinger. Enables secure cookies and HSTS. |
| `PORT` | *(set by Hostinger)* | `npm start` honours it. |
| `PAYMENT_ENCRYPTION_KEY` | *(64 random hex chars)* | Encrypts payment gateway and Google keys stored in the database. Keep a private copy. |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | *(service account key)* | Optional. Reads partner Google Sheets for room availability. See AVAILABILITY_SHEETS.md. |
| `CRON_SECRET` | *(32 random hex chars)* | Optional. Lets a cron job call `/api/cron/stay-sync?key=...` every 5-10 minutes. |

Generate random values on any machine with Node, or with an online password generator:

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

## 4. Build and start

In the Node.js app settings:

- **Install command:** `npm ci`
- **Build command:** `npm run build`
- **Start command / entry:** `npm start`

The build does not need the database (all pages render on request), so it succeeds before the DB is ready.

## 5. Create tables and load the existing content

Run once, from hPanel's SSH terminal (Advanced > SSH Access) inside the app folder:

```bash
npm run db:migrate
```

```bash
npm run db:seed
```

`db:migrate` applies `database/migrations/*.sql` and records them in `schema_migrations`. `db:seed` loads the content migrated from the old WordPress site (tours, events, visas, houseboats, resorts, blog, settings, menus, redirects). Both are safe to re-run.

No SSH? Import `database/schema.sql` and then `database/seed.sql` in phpMyAdmin (hPanel > Databases > phpMyERP > Import).

## 6. Create the first admin (no default passwords exist)

Option 0, PIN-only owner: import the privately delivered `erp-owner.sql` in phpMyAdmin after `schema.sql` and `seed.sql`. It holds only bcrypt hashes and must never be committed. Sign in at `/erp/login` with the PIN; `ADMIN_SETUP_TOKEN` is then not needed. Change the PIN from ERP > My account (the current PIN is accepted as proof).


Option A, in the browser: with `ADMIN_SETUP_TOKEN` set, open `https://<your-domain>/erp/setup`, enter the token, your name, email and a password of 12+ characters. The page closes itself as soon as one account exists. Then **delete `ADMIN_SETUP_TOKEN`** and restart the app.

Owner PIN from the environment (no SSH needed, also if the owner email or password is lost): in hPanel add the environment variable `ERP_OWNER_PIN` with a PIN of at least 8 characters (not a simple sequence such as 12345678) and redeploy. `/erp/login` then opens with the PIN box, and that PIN signs in as the first super admin (the account made at first setup), unlocking it if needed. It is read on every sign-in and never stored: change the variable and redeploy to change the PIN, delete it to turn it off. In ERP > My account you can see the account email and set a new password. If the value breaks the PIN rules, it is ignored and the app log says why (`[owner-pin] ...`). If the PIN contains `#`, enter it in double quotes (`"abc#123"`): some hosts write variables to a `.env` file, where an unquoted `#` cuts the value off. The quotes are removed by the app.

Option B, over SSH:

```bash
npm run admin:create -- --email owner@vromonchokro.com --name "Owner Name"
```

It prompts for the password. Create separate accounts for each staff member under ERP > Users & roles.

## 7. Uploads

Uploaded images are written to `UPLOAD_DIR` and served by the app at `/uploads/...`. Images imported from the old site ship in `public/seed/`. Back up `UPLOAD_DIR` and the private documents folder (`PRIVATE_DIR`) together with the database (see BACKUP_RESTORE.md). The private folder holds guests' passport copies: keep backups of it private.

## 8. After the first deploy

1. ERP > Settings > SEO & analytics: add the GA4 ID and Search Console verification code. Untick "Hide the whole site" when going live.
2. ERP > Settings > Business details: paste the Google Maps embed URL.
3. Submit `https://vromonchokro.com/sitemap.xml` in Google Search Console.
4. Switch DNS only after the client signs off on staging. The `redirects` table and `next.config.ts` already map the old WordPress URLs with 301s, so old links and rankings carry over.

## 9. Updating

Push to the deployment branch (or upload the new build), then restart the app. Migrations from `011` onward are applied automatically when the app starts (recorded in `schema_migrations`, one server at a time), so no SSH step is needed for them; the app log shows `[migrate] applied ...`. Older migrations (001 to 010) still need `npm run db:migrate` on a fresh database. Migrations only add; they never drop data.

## 10. Troubleshooting

| Symptom | Check |
| --- | --- |
| 500 on every page | DB variables wrong or database not migrated. Check the app log in hPanel. |
| Admin login loops back to login | `NODE_ENV=production` requires HTTPS for the session cookie. Enable SSL for the domain. |
| "Security check failed" on admin saves | `SITE_URL` does not match the domain in the browser. |
| Uploads vanish after redeploy | Older versions kept uploads inside the app folder. Since this version they go to `~/vromonchokro-data/uploads` (see SEO & go-live → Uploads stored safely). Re-upload anything uploaded before. |
| "Too many connections" | Lower `DB_POOL_SIZE`. |
