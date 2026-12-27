# Round 7: rooms, ERP booking desk, invoices, attendance, hero, customizer

Everything below is editable from the ERP. Migrations 013 and 014 apply themselves on the first start after deploy.

## Rooms (resorts and houseboats)
ERP > **Rooms & photos** (sidebar, under Travel content) lists every resort and houseboat with its rooms, a photo count and a status ("No rooms yet", "N without photos", "Ready"). Open one to add rooms. The same page opens from the **Rooms** card at the top of each resort / houseboat edit page, and from Room availability > a property.

Each room type has: name (Bangla/English), units (how many identical rooms), max guests, price per night, bed, short note, description, amenities (one per line) and photos/videos (upload from the device, media library, or a Cloudinary / YouTube / Google Drive link). The first photo is the cover. Content editors and booking staff can both edit rooms.

The public resort / houseboat page shows every active room with its photos (gallery), bed, guests, amenities and price. A guest picks one or several rooms and books only those. A property with no rooms keeps the old whole-property enquiry form.

### Room details from the sheet ("Rooms" tab)
Add a tab named **Rooms** to the partner sheet (any row in the first five can be the header):

| Room | Units | Price | Guests | Bed | Amenities | Photo 1 | Photo 2 | Video |
|---|---|---|---|---|---|---|---|---|
| Deluxe | 4 | 4500 | 3 | 1 king bed | AC, Balcony, Hot water | https://... | https://... | https://youtu.be/... |

Bangla headers work too (রুম, ইউনিট, ভাড়া, অতিথি, বেড, সুবিধা, ছবি). Only filled cells change a room; photos are added, never removed. Google Drive photo links work when the file is shared "Anyone with the link". A new name creates a new room. Import the sheet (Rooms & photos > a property > Import from link) and it is read again every 30 minutes with the availability sync. A tab named "Rooms" that is a date grid is treated as availability, not as room details.

## Booking desk (walk-in and phone bookings)
ERP > New booking. Customer, item, rooms with quantities and price override, extra services and food (catalogue: ERP > Services & food), advance payment (cash, or bKash/Nagad/bank with Transaction ID), who received it and who handles it. In the bookings list the eye icon opens and edits a booking, the printer icon opens the invoice.

## Invoices
A4 print and PDF, office copy, customer copy or both. Four templates; the default is "Signature" (Settings > Invoice). Rooms, services and food are printed as separate small sections.

## Questions on packages
Every package page has "Ask a question" (phone required). Questions land in ERP > Enquiries and are assigned automatically to the least busy support or reservations staff member (switch off in Settings > Office & team).

## Attendance
Dashboard: "I'm in" and "Leaving now". ERP > Attendance shows the month for everyone (heads) or yourself, with late days and absences counted. Office start time, grace minutes and weekly off days: Settings > Office & team. Heads can click a day to mark leave or fix times.

## Logo animation & welcome popup
ERP > Site > **Logo animation & popup** (`/erp/welcome`, section "Settings & alerts"). Saved in the `appearance` settings; defaults and limits are in `src/lib/welcome.ts`.

- **Logo animation:** on/off; 1 to 15 seconds (default 3); full animation, only the hiker, or a simple logo; on every load or once per visit; any page or only the homepage. Never on a guest's own booking and payment page. The walk stretches with the length up to about 5 seconds, after that the finished logo stays.
- **Popup:** on/off; 3 to 120 seconds or until closed (never chosen = 8 for an offer, 12 for packages); a wait of 0 to 60 seconds after the logo; the offer marked "Show as popup after the logo intro" (ERP > Offers), packages, or both in that order; once per visit, once a day or on every load; any page or only the homepage. Never on booking and payment pages. Escape or X closes it, and the clock stops while a mouse is on it.
- **Preview** plays the current choices in the ERP before saving.

## Hero section
ERP > Hero section. Sliding photos (add, hide with the eye icon, reorder, rename) or a cinematic background video: a YouTube link, a Cloudinary/.mp4 link, or an upload up to 200 MB. The video plays muted, loops and covers the whole section; a cover picture shows while it loads. Badge, headline, subheadline, search box and photo dots each have an eye icon to show or hide them. A hidden headline is still read by Google.

Large uploads: the server limit is the UPLOAD_MAX_MB / video setting (Settings > Media, default 200 MB) and the hosting's own request limit. Cloudinary's free plan stops at 100 MB per video. For big drone videos, YouTube is the most reliable and fastest for visitors.

## Customize
ERP > Customize. Eight colour themes or your own two colours (main and button); shades are generated and white text readability is checked. Header main button label and link, and the "My booking" link label and show/hide.

## Reports
ERP > Reports (owner and accounts). Per month: bookings, booked value, verified cash received, expenses, cash minus expenses; money still to collect across all bookings; trips leaving in the next 7 days with call buttons; best sellers; bookings per staff member and per channel.

## Google Sheets (two-way)
Room availability pulls from the partner's sheet every few minutes while people browse (default 5 for new sources, "Sync now" for instant). Website and ERP bookings are written back to the sheet only when a Google service account is saved and the sheet is shared with that service account email as **Editor**. Without it the site still reads the sheet; it just cannot write.

One-step import (link) switches write-back on by itself when the service account can open the sheet: bookings are appended to a tab named **Website bookings** (created automatically, with a header row). Staff settings made in Advanced sheet settings are kept on re-import.
