# Offers, featured video, guest memories, Cloudinary and expenses

## 1. Database update (once)

Import `database/migrations/006_offers_media_memories.sql` in phpMyAdmin (Import tab) after 001 to 005. It is safe to run twice. A fresh install from `schema.sql` + `seed.sql` already includes it.

It adds the `offers`, `memories` and `expenses` tables, the featured-video / offers / memories homepage sections, the "Offers" link in the header and footer, the "Guest memories" footer link, and two settings groups (Media & Cloudinary, Logo intro). Until it is imported, the site keeps working and the new sections simply stay empty.

## 2. Offers and promo codes

ERP > Offers & memories > **Offers & promo codes**.

- Every published offer that is inside its dates (and not used up) shows on `/offers` (`/bn/offers`) and in the homepage "Current offers" section.
- Tick **Featured** to show an offer as the large campaign banner at the top of the offers page.
- **Promo code** (optional): letters, numbers and dashes. The card shows the code with a copy button and a "Book with this code" button that opens `/book?promo=CODE`.
- Discount: none, percent (with optional maximum) or a fixed amount; optional minimum booking amount; applies to all bookings or only tours / events / resorts & houseboats / visas; optional usage limit.
- On the booking form the guest types (or gets pre-filled) the code. The server checks it again when the booking is saved, takes one use from the limit and stores the code and discount on the booking. Staff see "Promo code XXX" on the booking page and can still change the final price.
- If the package has no website price, the code is recorded and the team applies the discount when confirming the price.

## 3. Featured video on the homepage

ERP > Homepage > **Homepage builder** > "featured_video". Set **Video**:

- a YouTube, YouTube Shorts, Facebook, Instagram, TikTok or Cloudinary link, or
- **Choose / upload** to pick or upload a video from the device.

The **Image** field is the cover shown before the video plays (YouTube links get a cover automatically). The section shows Share (phone share sheet), Facebook, WhatsApp and Copy link buttons. Without a video the section is hidden.

## 4. Guest memories

- Guests submit on `/memories`: name, mobile, trip, story, up to 6 photos (resized to WebP on the server) and one short video, or a link to their Facebook / Instagram / TikTok / YouTube post or reel.
- Every submission waits under ERP > Offers & memories > **Guest memories** (the sidebar shows the number waiting). Approve, reject, feature, reorder or delete there. Deleting also removes the uploaded files.
- Staff can add a memory directly (for example a guest's public Facebook reel) with **Add a memory**; it is approved at once.
- Approved memories show on `/memories` and in the homepage "Guest memories" section.
- Turn guest submissions off, or change the photo / video limits, in ERP > Settings > Media & Cloudinary.

## 5. Cloudinary (keeps the hosting light)

1. Create a free account at cloudinary.com.
2. Console > Dashboard: copy the **Cloud name**.
3. Settings > Upload > Upload presets > **Add upload preset**: Signing mode **Unsigned**, folder e.g. `vromonchokro`. Save and copy the preset name.
4. ERP > Settings > **Media & Cloudinary**: paste the cloud name and the preset name, tick "Upload new ERP files to Cloudinary", save.

Never paste the Cloudinary **API secret** anywhere in the ERP or the code. The unsigned preset is designed to be used from the browser.

With Cloudinary on, ERP uploads go from the browser straight to Cloudinary in 20 MB pieces, so large videos never pass through the hosting. Images from Cloudinary are served resized and in modern formats from its CDN. You can also paste any Cloudinary or other https image / video link in Media library > Add by link.

Without Cloudinary, files are stored in `uploads/` on the hosting. Videos up to the "Largest video upload" setting (default 100 MB, max 300) are accepted, but the hosting's own request limit may be lower; if a big upload fails there, use Cloudinary or a YouTube link.

Guest memory uploads always go to the hosting (they are small and resized), so guests never need Cloudinary access.

## 6. Reviews from Google / Facebook

ERP > Homepage > **Reviews & testimonials**: set Source (Google or Facebook) and paste the link to the review. The homepage shows "Read on Google / Facebook" under that review.

## 7. Expenses and customers

- ERP > Reservations > **Expenses** (owner, admin, accounts): record supplier, hotel, transport, salary and other costs, optionally linked to a booking invoice number. The dashboard shows this month's expenses and "Collected minus expenses".
- ERP > Reservations > **Customers (CRM)**: every guest who booked or enquired, grouped by mobile number, with booking count, booked value, paid amount, last activity, and call / WhatsApp buttons.

## 8. Logo intro

ERP > Site > **Logo animation & popup**: on/off, seconds, look, how often and on which pages (see ROUND7_FEATURES.md). Moving between pages inside the site never replays it.

The intro is built from the original vector logo (Illustrator file), split into its parts in
`src/components/site/logo-paths.ts`: the rule, each letter, the two mountain ranges and the hiker.
Timeline (about 3.6 s, click or Escape skips): a warm sunrise glow, the rule draws out from the
centre, the letters rise into place, the ranges lift from behind the rule, the hiker climbs up onto
the summit with a few soft steps and stands straight, the red letter glows, a golden light sweeps
across, then the finished logo flies into the header logo's place while the backdrop fades. It is
CSS only (plus a small script for the final flight), renders on the server, and is skipped for
visitors who ask their device for reduced motion.

`public/brand/logo-white.png` (720 × 304), `logo-dark.png` (540 × 228) and `logo.svg` are exported
from the same vector file, so the header, footer, ERP and invoices are sharp on high-density screens.

## 9. Header menu (BookingPaper order)

The header runs nearly edge to edge like the reference: logo at the far left, 96 px tall on desktop,
menu text 16 to 18 px semibold (grows with the screen), checked to stay on one line from 1280 px up
in both languages.


Import `database/migrations/007_header_menu.sql` after 006. It rebuilds the header menu once as Home, Destinations, Packages (dropdown: all, domestic, international, off-beat, group events), Ships, Resorts, Visa, Offers (with a DEALS badge), Gallery, About, Contact, and adds a "badge" field to menu items. Blog stays in the footer. Re-running it does not touch a menu you have since edited. The top bar now has an Admin Portal link, and the header button is "Book a Trip" (opens /book) with "My booking" (booking tracker) beside it on wide screens. The full menu shows on screens 1280px and wider; smaller screens use the menu button.

The new `/gallery` page shows every published item from ERP > Gallery & reels: videos and reels first, then photos (click to zoom), with album filters when there is more than one album.
