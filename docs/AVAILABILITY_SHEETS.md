# Room availability from partner Google Sheets

Resorts and houseboats keep their bookings in Google Sheets. The website reads those sheets, shows guests which room is free on which day, lets them book and pay online without a staff member, and (if allowed) writes the paid booking back into the partner's sheet.

## How it works

1. **Rooms.** In ERP > Room availability, open a property and add its rooms (or cabins). `Units` is how many identical rooms of that type exist. `Name in sheet` is how the resort writes it (several names: `Deluxe 1, Deluxe 2`; `Deluxe 3` also matches `Deluxe`).
2. **Sheet.** Paste the partner's sheet link, pick the layout, press **Test** to see what would be read (rooms found, names that match no room, booked nights in the next 14 days), then **Save and sync**.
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

- Real date cells and typed dates both work: `13/12/2026` (day first), `2026-12-13`, `13 Dec 2026`, Bangla digits and month names.
- A cell is **booked** when it is not empty, unless it says a "free" word (default: available, free, vacant, ফাঁকা, খালি, `-`). Set **Words that mean booked** if the resort writes notes in free cells.
- In a booking list, rows whose status contains `cancel` or `বাতিল` are ignored. Check-out day is not a booked night.
- Our own bookings in the sheet (cells/rows with our invoice number) are never counted twice.

## What each resort must do

- **Read only:** share the sheet with the service-account email shown in ERP > Room availability, as **Viewer**. (With only an API key, the sheet must be "Anyone with the link can view" instead.)
- **Bookings written into their sheet:** share as **Editor**. If they will not give Editor access, choose "Add a row to a booking list" and point it at a sheet the agency owns, then tell the resort from there.
- Keep room names the same as in the ERP, keep dates as real dates, and do not rename the tab without telling the agency.

The agency's own Google login having "view access" is not enough: the server cannot use a person's login. It needs the sheet shared with the service account (or public view).

## One-time Google setup (about 10 minutes)

1. Go to console.cloud.google.com, create a project (e.g. "vromonchokro-sheets").
2. APIs & Services > Library > **Google Sheets API** > Enable.
3. IAM & Admin > Service accounts > Create. No roles needed. Open it > Keys > Add key > JSON. A `.json` file downloads.
4. Either:
   - **Recommended on Hostinger:** add an environment variable `GOOGLE_SERVICE_ACCOUNT_JSON` with the whole file content (or its base64), then Redeploy; or
   - paste the file content in ERP > Room availability > Connect Google (needs `PAYMENT_ENCRYPTION_KEY` to be set; the key is stored encrypted and never shown again).
5. Copy the service-account email from the ERP and send it to each resort to share their sheet.

Never commit the JSON key, paste it in chat, or put it in client code. If it leaks, delete the key in Google Cloud and create a new one.

## Environment variables

| Variable | Needed | What |
|---|---|---|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Recommended | Service account key (JSON or base64). Overrides a key saved in the ERP. |
| `GOOGLE_SHEETS_API_KEY` | Optional | Read-only alternative for public sheets. |
| `PAYMENT_ENCRYPTION_KEY` | Already used for gateways | Also encrypts a Google key saved in the ERP. |
| `CRON_SECRET` | Optional | 16+ random characters. Enables `GET /api/cron/stay-sync?key=...` for a Hostinger cron job (every 5-10 min). |

`SHEETS_API_BASE` and `GOOGLE_TOKEN_URL` exist only for automated tests (they point the app at a fake Google). Never set them on Hostinger.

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
