# Room availability from partner Google Sheets

Resorts and houseboats keep their bookings in Google Sheets. The website reads those sheets, shows guests which room is free on which day, lets them book and pay online without a staff member, and (optionally, with a Google service account) writes the paid booking back into the partner's sheet.

## How it works

1. **Rooms.** In ERP > Room availability, open a property and add its rooms (or cabins). `Units` is how many identical rooms of that type exist. `Name in sheet` is how the resort writes it (several names: `Deluxe 1, Deluxe 2`; `Deluxe 3` also matches `Deluxe`).
2. **Sheet.** Paste the partner's sheet link (shared as "Anyone with the link > Viewer"), pick the layout, press **Test** to see what would be read (rooms found, names that match no room, booked nights in the next 14 days), then **Save and sync**.
3. **Calendar.** A room-night is taken when the sheet marks it, when staff block it in the ERP, or when a website booking holds it. The ERP shows S (sheet), W (website) and M (manual) per day. Click a day (and a later day for a range) to block or free it.
4. **Guests.** The resort/houseboat page shows a "Which rooms are free" box with the rooms, a two-month calendar and the total. **Book and pay** creates the booking and holds the room for **30 minutes**.
5. **Payment.** Before sending the guest to SSLCommerz/EPS the server reads the sheet again. If the resort filled the room meanwhile, the guest is told and no money is taken. When money arrives (gateway, or a bKash payment staff verify), the server checks the sheet one more time, **confirms the booking automatically** and writes it into the sheet.
6. **Conflict.** If the resort filled the room between that last check and the payment (seconds, but possible), the booking is flagged **CONFLICT** in red in the bookings list, the booking page and the property page. Staff call the resort and move or refund the guest.
7. **Cancel.** Cancelling a room booking in the ERP frees the room and removes it from the sheet (clears the cells, or adds a "Cancelled" row).

### Sheet layouts

| Layout | Looks like | Write-back |
|---|---|---|
| Dates down the side | Column A = dates, one column per room (header row = room names) | Writes `VC-2612-00012 Name (website)` into the first empty cell of that room for each night, or adds a row |
| Dates across the top | Header row = dates, one row per room | Same as above |
| Booking list | One row per booking: Room, Check-in, Check-out, optional Status | Adds a row in their columns (Room, dates, guest, phone, `Booked`, invoice number) |
| Day by day (month tabs) | Per date a block: a header row (তারিখ, কেবিনের নাম, Booking Available, ...), the date on the first room row, one row per room with `Booked`/`Available` | Read only (staff tell the resort), or add rows to a separate agency sheet |

**Day by day** is the format of the Padma houseboat sheet ("জলের গান"): one tab per month named like `December-26` or `January 27`. Every tab is read, so a new month's tab is picked up without touching the ERP. The month and year come from the tab name; the date cell gives only the day (`December 1`, or a date cell whose year was typed wrong). Rows without a room name (spare rows) are ignored. Columns are found by their header text (তারিখ/Date, কেবিন/রুম/Room, Booking/Status); type the exact header only if detection fails. In link mode the whole workbook is downloaded once as .xlsx.

- Real date cells and typed dates both work: `13/12/2026` (day first), `2026-12-13`, `13 Dec 2026`, Bangla digits and month names.
- A cell is **booked** when it is not empty, unless it says a "free" word (default: available, free, vacant, ফাঁকা, খালি, `-`). Set **Words that mean booked** if the resort writes notes in free cells.
- In a booking list, rows whose status contains `cancel` or `বাতিল` are ignored. Check-out day is not a booked night.
- Our own bookings in the sheet (cells/rows with our invoice number) are never counted twice.

## Simplest: one-step import (recommended)

ERP > Room availability > the property > **Update rooms and booked days from the resort's sheet**:

- **Upload the Excel file** (Google Sheets: File > Download > Microsoft Excel), or
- **paste the Google Sheet link** (shared as "Anyone with the link > Viewer") and press **Import from link**.

The layout is detected by itself (all four layouts below, every tab). If the property has no rooms yet, the room names in the sheet become its rooms (set their price and guests afterwards; a room without a price cannot be booked online). An uploaded file is a snapshot: upload again after the sheet changes. A link keeps updating by itself. The detailed form is still under "Advanced sheet settings".

## Share by link (no Google Cloud)

This is the default and needs nothing from Google Cloud, no JSON file and no environment variable.

1. The resort opens its sheet > **Share** > General access > **Anyone with the link** > **Viewer**.
2. They open the tab that has the bookings and copy the link from the address bar (it ends in `#gid=...`, which tells us the tab).
3. In ERP > Room availability > the property: add the rooms, paste the link, press **Test**, then **Save and sync**.

Limits of link mode:

- **Read only.** The website cannot write paid bookings into the resort's sheet. The booking page and list show an amber **Tell the resort** badge; staff call or WhatsApp the resort, who mark the room themselves.
- Anyone who has the link can read the sheet. Ask the resort to keep guest phone numbers out of that tab, or to use a separate tab/sheet for the website.
- The sheet is read as plain text (CSV), so dates are read as typed. Day-first (`13/12/2026`) is assumed; a sheet typed month-first (`12/13/2026`) is detected automatically.

## Optional: write bookings into the resort's sheet (service account)

Only needed if the website should mark paid bookings in the resort's sheet by itself.

1. Go to console.cloud.google.com, create a project (e.g. "vromonchokro-sheets").
2. APIs & Services > Library > **Google Sheets API** > Enable.
3. IAM & Admin > Service accounts > Create. No roles needed. Open it > Keys > Add key > JSON. A `.json` file downloads.
4. ERP > Room availability > **Optional: write bookings into resort sheets** > paste the file content > Save. (Or set `GOOGLE_SERVICE_ACCOUNT_JSON` on Hostinger and Redeploy.)
5. Each resort shares its sheet with the service-account email shown in the ERP as **Editor**. A sheet that is only shared by link still works for reading; only the writing is skipped.

The key saved in the ERP is encrypted with `PAYMENT_ENCRYPTION_KEY` if it is set, otherwise with a key derived from the database login. **If you change the database password (or user/name) and do not set `PAYMENT_ENCRYPTION_KEY`, paste the Google JSON again.**

Never commit the JSON key, paste it in chat, or put it in client code. If it leaks, delete the key in Google Cloud and create a new one.

## What each resort must do

- Keep room names the same as in the ERP, keep dates in one column/row, and do not delete or reorder tabs without telling the agency (the link points at a tab).
- Our own bookings in the sheet (cells/rows with our invoice number) are never counted twice.

## Environment variables

None are required for link mode.

| Variable | Needed | What |
|---|---|---|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Optional | Service account key (JSON or base64), for writing into sheets. Overrides a key saved in the ERP. |
| `GOOGLE_SHEETS_API_KEY` | Optional | Not needed any more (link mode reads public sheets without it). |
| `PAYMENT_ENCRYPTION_KEY` | Optional here | If set, encrypts a Google key saved in the ERP. |
| `CRON_SECRET` | Optional | 16+ random characters. Enables `GET /api/cron/stay-sync?key=...` for a Hostinger cron job (every 5-10 min). Without it, sheets sync when someone opens a resort page or the ERP. |

`SHEETS_API_BASE`, `GOOGLE_TOKEN_URL` and `SHEETS_PUBLIC_BASE` exist only for automated tests (they point the app at a fake Google). Never set them on Hostinger.

## Freshness and the double-booking window

- Sheets are re-read when someone opens a property page and the last read is older than the property's interval (default 10 minutes), when a guest books, before payment starts and when the money arrives. With `CRON_SECRET` and a cron job, also in the background.
- Google allows about 60 reads per minute per user for this project; the default settings stay far below that.
- There is no live link to the resort's own phone bookings. A resort booking typed into the sheet after our last check and before the guest's payment lands is caught at payment time (refused) or flagged as a conflict after it. Ask resorts to update the sheet immediately; for very busy properties lower the interval to 2-5 minutes.

## Payments

Online "Book and pay" needs live SSLCommerz or EPS credentials in ERP > Payment methods. Without them the guest can still book and send a bKash/Nagad payment; the room stays held while that payment is pending, and the booking confirms itself (and is written to the sheet) when staff verify the payment. A booking that is held but never paid frees the room after 30 minutes (90 minutes if the guest opened the gateway page and left).

## Roles

- Everyone with bookings access: view the calendar, sync now.
- Reservations and admins: rooms, manual blocks, retry a failed sheet write.
- Admins: sheet settings and the Google connection.

## Database

Migration `010_stay_availability.sql`: `property_rooms`, `availability_sources`, `room_blocks`, `app_secrets`, and the booking columns `room_id`, `hold_expires_at`, `sheet_status`, `sheet_error`. Safe to re-run.
