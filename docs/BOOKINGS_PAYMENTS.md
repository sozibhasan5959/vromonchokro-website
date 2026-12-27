# Bookings, invoices and payments

## Setup on Hostinger (once)

1. Import `database/migrations/005_bookings_payments.sql` in phpMyAdmin. It is safe to run twice.
2. Add the environment variable `PAYMENT_ENCRYPTION_KEY` (random, at least 32 characters), then Redeploy.
   It is needed only to save online gateway credentials. Keep a private copy.
3. In the ERP: Settings > Invoice (template, paper size, terms), Settings > Booking & payments (advance %),
   Payment methods (bKash/Nagad/bank numbers, gateways), Staff & permissions (add staff with PINs, open sections).

## Customer flow

- Detail pages (tours, events, resorts, houseboats) show **Book now** (form on top) and **Booking enquiry** (below).
  Visas with a fee can be booked too (travel date only). `/book` is a standalone booking page with a package selector.
- A booking gets a sequential invoice number `VC-YYMM-00001` and a random 32-character token.
  The customer page is `/booking/<token>` (`/bn/booking/<token>` in Bengali): thank-you message, status tracker,
  compact receipt, payment options and print (A4 customer copy). `/booking/track` finds it by invoice number + phone.
- The website price is an **estimate** (`price_from` × adults). Staff confirm the final price in the ERP.
- Manual payments (bKash, Nagad, Rocket, bank): the customer submits the transaction ID; it stays `pending`
  until accounts staff verify it.
- Online payments (EPS, SSLCommerz): offered only once the booking is confirmed (setting can allow earlier when
  the price is confirmed). A payment becomes `verified` only after the server asks the gateway's API
  (SSLCommerz validation API / EPS CheckMerchantTransactionStatus) and the amount matches. The browser redirect
  alone never marks anything paid. IPN URL: `/api/public/pay/ipn`.

## ERP

- **Bookings & invoices**: search by invoice no., name, phone or transaction ID; filters; CSV export; KPIs.
- **Booking page**: status workflow (pending, confirmed, completed, cancelled) with "confirmed by" staff,
  received by / handled by staff, price lines with extras and discount, payment ledger, timeline notes,
  customer link with WhatsApp share, office note.
- **Invoice**: 3 templates (Classic, Modern, Compact), paper A4 / A5 / Letter, customer copy + office copy
  (each on its own page), English or Bengali. The office copy adds staff names and the office note.
- **Payments**: all payments, verify / reject / refund, re-check online payments with the gateway.
- **Enquiries** can be turned into a booking with one click.
- **Website text**: override any button or label in both languages.

## Roles

| Role | Can do |
| --- | --- |
| super_admin | Everything, including staff |
| admin | Bookings, payments, payment methods, content, settings, backups |
| reservations | Bookings (create, price, confirm, cancel), enquiries, messages |
| accounts | View bookings, record and verify payments |
| support | Look up bookings, record pending payments, enquiries, messages |
| editor | Website content only |

Staff can be created with a PIN only (no email). PINs are bcrypt-hashed and must be unique.

## Security notes

- Gateway secrets are AES-256-GCM encrypted with `PAYMENT_ENCRYPTION_KEY` and never sent to the browser.
- Prices and item titles are read from the database, never trusted from the form.
- Public forms are rate-limited, same-origin checked and have a honeypot.
- Customer pages are `noindex` and need the unguessable token; track lookup needs invoice no. **and** phone.

## Tested / not tested

- Tested locally (Playwright `tests/e2e/bookings.spec.ts`): booking EN/BN, thank-you, track, customer bKash
  report, ERP price/confirm/verify, invoice copies and templates, staff PIN login and role limits.
- Not tested: real EPS and SSLCommerz calls (no credentials, and the build environment cannot reach them).
  Test each gateway in sandbox mode before going live.

## Payment page (migration 023)
- A website booking is a draft until the guest pays or sends proof of a payment. `/booking/<token>` sends an unpaid guest back to `/booking/<token>/pay`; staff see drafts under "Not paid yet". This also holds for bookings without a price. If no payment method is switched on, the booking goes straight in.
- Smallest first payment, in this order: set on the booking, set on the package, tickets 100%, international packages 50% (Settings > Booking & payments), everything else any amount from 10 taka. Never more than the amount still open; payments waiting for a check count as paid.
- Proof (migration 025): transaction ID, the number it was sent from **and** a screenshot (JPG, PNG, WebP, PDF up to 10 MB). Screenshots are private files, opened by staff from the payment row ("Screenshot").
- Rooms: an online payment smaller than the suggested advance does not confirm the room by itself; staff confirm it.

## Day-long trips
Check-in and check-out may be the same date. A room then blocks that one night. Each room can have its own **Day trip price** (ERP > Rooms & photos > room, migration 024 `property_rooms.day_price`): per room, or a flat price per person when the room is priced per person (no group tiers or discount; a child never pays more than it). Empty = one night's price. The Google Sheet "Rooms" tab may have a "Day trip price" column.

## ERP > New booking
"Package" takes a saved item or any typed text, for every type (tour, resort, houseboat, visa...). Typed items need a rate. Dates are always dd/mm/yyyy (`src/components/DateInput.tsx`).

## Payment check, invoice, check-in and check-out (migration 025)
- Staff hear about a booking once: when the guest submits the first payment (Telegram, ERP popup, phone push). Reaching the payment page sends nothing. A later payment on the same booking sends one message of its own.
- After submitting, the guest sees a thank-you page. There is no invoice there, whatever amount was typed.
- **Check & verify**: staff type the amount that really arrived. Only that amount counts; what the guest typed is kept (`booking_payments.claimed_amount`).
- Fully paid: the guest's link says the payment was successful and has no payment form. **Show invoice to customer** (accounts, admin, reservations) puts the PDF on that page; possible only with nothing due. With an e-mail address on the booking and a mailbox set in ERP > Notifications, one e-mail is sent, never more.
- **Check in / Check out** on the booking and on the dashboard ("Bookings given to me"). Allowed for reservations, admins and the staff member the booking (or its check-out) was given to. Check-out finishes the booking and shows the invoice when nothing is due; with money due it follows by itself when the rest is verified.
- Confirming a booking sends the guest nothing; their link shows "booking confirmed".

## Tour packages with prices

ERP > Tour packages > a tour > "Packages with prices": name, price per person, photos, short note, what is included. The tour page shows them as
cards; the guest picks one, a date and travellers, sees the total and goes on to payment. Children are not charged on the form (the team confirms
the child price). A tour without packages is booked at its own "price from". The booking item is `tour:slug#key`; the key is made from the package
name and price, so a page opened before a price change is refused instead of booking the old price.

## Who received the money (migration 028)

`booking_payments.received_by`: chosen when staff enter a payment ("Who received the money"); for a payment a guest reported it is the person who
verifies it; gateway payments have nobody and show as "Paid online". The dashboard's Money part shows bookings worth / paid / due for the chosen
dates, money received, waiting to be checked, total due, expenses, and a table per person split into cash, mobile banking and bank.
Older payments got the person who entered or confirmed them.

## Deleting (super admin, with password)

- One payment: bin button in Payments and on the booking. Paid and due are counted again and the booking gets a note.
- Several at once: tick rows in Bookings, Payments, Enquiries, Dream tours, Tour plans, Messages or AI chats, then Delete.
- Everything: System > **Clear test data**. Tick kinds, optionally only up to a day, type DELETE. "Start invoice numbers from 00001 again" works only when
  no booking is left. Tours, rooms, photos, settings, staff accounts and the activity log are not touched. Download a backup first; there is no undo.
- Deleting a booking frees its rooms and clears its marks in the partner's Google Sheet.
