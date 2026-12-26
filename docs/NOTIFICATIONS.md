# Booking notifications and the ERP app

Every new booking (website, room booking, AI chat, enquiry conversion, staff entry) triggers:

1. **Telegram**: one message per booking to the chosen chats, with guest, phone, dates, guests, rooms, total, payment / TrxID and a button that opens the booking in the ERP. A guest reporting a bKash / Nagad / bank TrxID on the website sends a second "payment submitted" message.
2. **Phone / desktop push**: a notification on every device where a staff member turned notifications on (ERP › Notifications), even when the ERP is closed.
3. **In the ERP**: a chime and a popup. Bookings that came while a person was away chime one after another (up to 5) the next time they open the ERP, then show in one popup.

## Set up Telegram (ERP › Notifications, admins)

1. In Telegram open @BotFather, send `/newbot`, give a name and a username ending in `bot`. Copy the token.
2. Paste the token and press **Check & save**. The server checks it with Telegram and stores it encrypted (`app_secrets`, sealed with `PAYMENT_ENCRYPTION_KEY`). It is never shown again or sent to the browser.
3. Open the bot and press **Start** (or add it to the team group and send a message there; for a channel make it an admin and post once). Press **Find chat id**, then **Add**.
4. **Send a test message**. When it arrives, the chat is saved and the alerts are switched on by themselves; the banner on top turns green (ON).

The page shows the last delivery time and the last error (for example "chat not found").

## Install the app

The ERP is a Progressive Web App on the same domain: manifest `/erp/manifest` (scope `/erp`), service worker `/erp/sw` (both served by Next.js routes in `src/app/erp/`, not static files: Hostinger's CDN caches static `.js` for a week and drops the `Service-Worker-Allowed` header).

- **Android (Chrome)**: ⋮ › Install app / Add to Home screen.
- **iPhone (Safari, iOS 16.4+)**: Share › Add to Home Screen. Notifications work only when the app is opened from the Home Screen (Apple's rule).
- **Computer (Chrome / Edge)**: install icon in the address bar.

Offline: pages opened before are shown from the device cache with an "offline" bar; saving needs internet. Signing out clears the saved pages and stops that device's notifications.

## Limits (browser rules, not settings)

- **Sound needs one tap.** Browsers do not play sound on a page until the person has tapped or clicked it. If the ERP opens without a tap, the popup shows "tap anywhere to hear", and one tap plays every waiting chime. Bookings stay "unseen" (and chime again next time) until they were really shown.
- **Push notifications use the phone's own notification sound.** A website cannot choose the sound of a system notification.
- The chime is made in the browser with Web Audio (no sound file).

## How it works

- `createBooking` calls `queueBookingAlert(id)`: 2.5 s later (rooms and payment saved by then) `deliverBookingAlert` claims the booking (`bookings.alerted_at`) so it is sent once, then sends Telegram and push. Failures never affect the booking.
- A Telegram message that could not be sent is tried again every minute (up to 8 times, for bookings of the last 24 hours): `bookings.telegram_at`, `telegram_tries`, `telegram_try_at`, `sweepTelegram()`. If Telegram refuses the formatting or the button, the message goes out as plain text.
- `users.notify_seen_id`: the newest booking this person was shown. `GET /api/erp/notify/feed` returns newer ones (not counting bookings they entered themselves); the ERP checks every 15 s and at once when a push arrives.
- Push uses VAPID keys made on first use and stored sealed in `app_secrets` (`web_push_vapid`). Subscriptions: `push_subscriptions`; ones the push service reports as gone (404 / 410) are deleted.
- Roles that get alerts: super_admin, admin, support, reservations, accounts. Telegram settings: super_admin, admin.
- Migration: `database/migrations/022_notifications.sql` (applied automatically at start-up).
