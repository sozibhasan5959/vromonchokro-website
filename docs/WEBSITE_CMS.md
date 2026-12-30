# Website CMS and the public website round of December 2026

## ERP > Website CMS (`/erp/cms`)

- One dropdown per part of the website (`src/lib/cms.ts`). Each has links to its editors, its settings, and every text of that part in Bangla and English.
- Search on top finds any text by the words seen on the website.
- Texts are saved in the setting `ui_text` (`PUT /api/erp/site-text`). It replaces the full set, so every screen sends all changed texts.
- Texts live in `src/lib/dictionary.ts` and `src/lib/text/*.ts` (parts, joined in `src/lib/site-parts.ts`). A new text shows in the CMS by itself.
- After adding dictionary texts run `node scripts/build-text-areas.mjs`: it reads the code and puts each text under the part that uses it. Without it the text is under "Other texts".
- `{n}`, `{name}` in a text are replaced by the website. The CMS warns when one is removed.
- Access: section "Website CMS, colours, text & menus". Settings blocks show only for people who may change settings.

## Team login

`/admin` opens the ERP login. No page of the website links to it.

## Trips

- `/international-tours` and `/domestic-tours` list packages and upcoming events of that region. Past events leave the list by themselves.
- Under each list: "Plan a trip", which opens `/plan-trip?region=...`. The form then shows only places of that region.
- Abroad: air ticket yes or no, no bus or train. Couples: number of couples. Solo: one person.
- The return date follows the nights, and a new return date changes the nights.
- After sending, the guest gets a PDF of their own answers (`TripPaper`). It is made in the browser and is not stored. The office works with the request in ERP > Custom tour requests.

## Find my booking (`/booking/track`, person icon)

- One value is enough: booking number, plan ID or phone (`src/lib/server/track.ts`).
- One value shows the status. Names are masked, and a phone search masks the numbers too, because anybody can type a phone number.
- Booking number and phone together open the booking page with invoice, payments and papers. A plan ID opens the plan and its PDF.
- 12 searches per 10 minutes per visitor.

## Visa

- Fees are behind "See visa fee". ERP > Visas: fee, "Price details" (lines of the fee) and papers.
- Papers: ready list (`src/lib/doc-library.ts`), an eye per paper, "Add item" for own ones, groups (everyone, job holders, business, students ...). Papers of a group are never compulsory on the booking page, since they do not fit every customer.

## Reviews

"Write a review" on the homepage and `/memories` saves a text review in `memories` (status pending). ERP > Memories & reviews: Approve publishes it.

Tests: `tests/e2e/website.spec.ts`. Migration: `029_trip_region_site_polish.sql`.
