# Security

## Secrets

- No credentials are committed. `.env*` files are git-ignored; only `.env.example` (empty values) is tracked.
- All configuration comes from environment variables. Nothing secret is exposed to the browser: there are no `NEXT_PUBLIC_*` secrets, and DB code is marked `server-only`.
- There is no default administrator or password anywhere in the code, seed or docs. The first account is created through `/admin/setup` (requires the one-time `ADMIN_SETUP_TOKEN` and only works while the users table is empty) or `npm run admin:create` over SSH.

## Authentication

| Control | Implementation |
| --- | --- |
| Password storage | bcrypt, cost 12 |
| Password policy | 12+ characters, letters and digits |
| Sessions | 256-bit random token in an `httpOnly`, `SameSite=Strict`, `Secure` (production) cookie. Only its SHA-256 hash is stored in `sessions`, so a database leak does not expose live sessions. 7-day expiry. |
| Brute force | 5 failed logins lock the account for 15 minutes; 20 failures per IP per 15 minutes block that IP; all attempts are logged in `login_attempts`. |
| User enumeration | Same error and the same bcrypt work whether or not the email exists. |
| Session revocation | Password change signs out other devices; deactivation, role change or password reset by an owner ends that user's sessions. |
| Setup endpoint | Token compared in constant time, rate-limited, guarded by a locking transaction so two simultaneous requests cannot both create an owner. |

## Authorization

Roles: `super_admin`, `admin`, `editor`, `support`. Capabilities live in one map (`can` in `src/lib/server/auth.ts`) and are enforced on the server for every admin page and API route, not just hidden in the menu.

| Capability | super_admin | admin | editor | support |
| --- | :-: | :-: | :-: | :-: |
| Enquiries, messages, subscribers | ✓ | ✓ | ✓ | ✓ |
| Content (tours, events, blog, media …) | ✓ | ✓ | ✓ | |
| Settings, menus, SEO, redirects, deletes of messages | ✓ | ✓ | | |
| Backups, activity log | ✓ | ✓ | | |
| Users and roles | ✓ | | | |

At least one active super admin always remains; users cannot demote or deactivate themselves.

## Request protection

- **CSRF:** every state-changing admin request must carry the session's CSRF token in `X-CSRF-Token` and pass a same-origin check. Login, setup and public forms require a same-origin `Origin`/`Referer`.
- **SQL injection:** all queries are parameterized. Column and table names in the generic CMS come only from the static resource config, never from the request.
- **Input validation:** zod schemas for public forms; per-field validation for CMS saves (slugs, URLs, image paths, dates, numbers, enums). Unknown columns are ignored.
- **XSS:** rich text is cleaned with an allow-list (`sanitize-html`) on save; plain text fields are stripped of HTML. JSON-LD output escapes `<`. React escapes everything else.
- **Spam:** public forms use a honeypot field, a minimum fill time and per-IP rate limits (in memory; correct for Hostinger's single Node process).
- **Uploads:** type detected from magic bytes (the browser's MIME type and file extension are ignored), size limit, images re-encoded with sharp to WebP (strips EXIF/GPS and any embedded payload), random file names, stored outside `public/`, served only for known image/PDF extensions with `nosniff` and a sandboxing CSP, path traversal blocked.

## Headers

Set in `next.config.ts` for every response: `Content-Security-Policy` (self plus Google Analytics, Maps and YouTube/Facebook embeds; `object-src 'none'`, `frame-ancestors 'self'`), `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS in production. `/admin` is `noindex` and disallowed in robots.txt. `X-Powered-By` is removed.

`script-src` includes `'unsafe-inline'` because Next.js hydration uses inline scripts. A nonce-based CSP is possible later via middleware if required.

## Audit trail

`activity_logs` records logins, setup, every create/update/delete/reorder, settings changes, uploads, exports and backups, with user and IP. Visible to admins under Admin > Activity log.

## Operational checklist

- [ ] Remove `ADMIN_SETUP_TOKEN` after the first account exists.
- [ ] HTTPS enabled on the domain (required for the admin cookie).
- [ ] Each staff member has their own account with the lowest role that works.
- [ ] Backups of the database and `UPLOAD_DIR` scheduled (see BACKUP_RESTORE.md).
- [ ] Downloaded SQL backups and CSV exports kept private: they contain customer phone numbers.

## Known limitations

- Rate limits are per process and reset on restart. If the app is ever scaled to several processes, move them to MySQL or Redis.
- No two-factor authentication yet.
- No payment processing exists; nothing in the booking flow takes money or confirms automatically.
