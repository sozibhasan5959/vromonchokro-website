# Testing

## What is tested

End-to-end tests (Playwright, Chromium) in `tests/e2e/`:

| Spec | Covers |
| --- | --- |
| `public.spec.ts` | Bengali home page and contact details, language switch, every listing page, tour category listing to detail page, events filter and no booking form on past events, search to plan-trip hand-off, branded 404, 301/308 legacy redirects, canonical/hreflang/OG/description/JSON-LD, sitemap and robots, admin `noindex`. |
| `booking.spec.ts` | Client/server validation, enquiry submission with `VC-YYMMDD-XXXX` reference and WhatsApp hand-off, admin finds it, changes status, adds a note, CSV export contains it, contact form message reaches the admin inbox. |
| `admin.spec.ts` | Redirect to login, wrong password, setup closed once an account exists, CSRF rejection, support role blocked from content and settings, tour draft hidden then published then edited (rich text) then deleted, duplicate/invalid slug errors, blog post publishing, image upload (converted to WebP, served, deleted), fake image rejected, settings change reflected on the site, homepage section reorder recorded in the activity log, SQL backup download. |
| `responsive.spec.ts` | At 320, 375, 768, 1024 and 1440 px: no horizontal scroll on nine public pages, mobile menu or desktop nav works, admin dashboard fits. |
| `team.spec.ts` | Owner gives a task to a teammate; a teammate cannot give tasks to others (UI and server); teammate starts the task (team board shows "Working on"), adds a note, finishes it; status update with location shows on the board and profile history; profile photo upload; enquiry assigned from the list (timeline note, "not assigned" filter); trip plan on the invoice's trip details page, task from a booking page, PDF download from the ERP and the guest page (real `%PDF` file). |
| `availability.spec.ts` | Sheet parser (date formats incl. Bangla, three layouts, free words, numbered room names, unknown names). Against a fake Google Sheets server: ERP rooms, connection card, sheet test and save/sync; public availability returns counts only; a guest books a room on the resort page (30-minute hold, price from the room rate); the last unit cannot be held twice and cancelling frees it; manual block/unblock; payment auto-confirms and writes the invoice into the room cells without counting it twice; payment start is refused when the resort filled the room, late money is flagged CONFLICT; cancelling clears the cells; booking-list sheet with append-row write-back, Viewer-only failure and retry; a sheet shared only by link is read without Google access (tab from the link's gid, month-first dates, clear error until it is shared); the day-by-day month-tab format of the Padma houseboat sheet, read by link (xlsx export, all tabs, month from the tab name) and through the service account; one-step import: Excel upload in the ERP creates the rooms and fills booked days, wrong file types are refused, the same sheet by link keeps syncing. |

Last run: **102 passed** (includes `documents.spec.ts` for customer document uploads and `editable.spec.ts` for ERP-editable home text and logo) against the production build (`npm run build && npm start`) with the seeded database. Static checks: `npm run typecheck` and `npm run lint` pass with no errors or warnings.

## How to run

Tests need a running app and a migrated, seeded database configured in `.env`. They are meant for the development/staging environment, never for production data.

```bash
npm run db:setup
```

```bash
npm run build && npm start
```

In a second terminal:

```bash
npm run test:e2e
```

Set `E2E_BASE_URL` to test another address (e.g. a staging subdomain whose database you control).

### Test accounts
`global-setup.ts` creates two throwaway users (`e2e-admin@example.test`, super admin, and `e2e-support@example.test`, support) with a random password generated for that run, and `global-teardown.ts` deactivates them and removes the test tours, posts, enquiries and messages. No passwords are stored in the repository.

### Notes
- Public forms reject submissions made within 2.5 s of page load (anti-bot), so tests wait 3 s before submitting.
- The enquiry form allows 6 submissions per IP per 10 minutes. Running the suite many times in a row against the same server can hit that limit; restart the server to reset it.
- Reports go to `playwright-report/` (git-ignored). Traces are off by default; add `--trace on` to debug a failure.

## Not covered by automated tests

- Real email/WhatsApp delivery (the site only opens WhatsApp with a pre-filled message; no email is sent).
- Google Analytics and Search Console (need real IDs).
- Hostinger-specific behaviour (proxy headers, file permissions). Check these on staging using the checklist in DEPLOY_HOSTINGER.md.
- Browsers other than Chromium.
- Real Telegram and real phone push services. `notifications.spec.ts` uses a fake Telegram Bot API and a fake push service (`tests/e2e/mock-notify.ts`). Run the app with `TELEGRAM_API_BASE=http://127.0.0.1:3995` in a local `.env`, and start it with `NODE_EXTRA_CA_CERTS=tests/e2e/.auth/push-cert.pem` after making a throwaway certificate: `openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 3650 -subj "/CN=127.0.0.1" -addext "subjectAltName=IP:127.0.0.1" -keyout tests/e2e/.auth/push-key.pem -out tests/e2e/.auth/push-cert.pem` (the push test is skipped without it). The fake push service decrypts each notification the way a browser does. Never set either on Hostinger.
- Real Google Sheets and real SSLCommerz/EPS payments. `availability.spec.ts` uses a fake Google server (`tests/e2e/mock-sheets.ts`) and is skipped unless the app runs with `SHEETS_API_BASE=http://127.0.0.1:3999`, `GOOGLE_TOKEN_URL=http://127.0.0.1:3999/token`, `SHEETS_PUBLIC_BASE=http://127.0.0.1:3999` and a throwaway `GOOGLE_SERVICE_ACCOUNT_JSON` in a local `.env` (generate one with `node -e` and `crypto.generateKeyPairSync`; never use these on Hostinger). Payments in that test are bKash payments verified by staff, which run the same confirmation code as a gateway callback.
