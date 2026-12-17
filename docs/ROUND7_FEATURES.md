# Round 7: rooms, ERP booking desk, invoices, attendance, hero, customizer

Everything below is editable from the ERP. Migrations 013 and 014 apply themselves on the first start after deploy.

## Rooms (resorts and houseboats)
ERP > Room availability > a property > Rooms. Each room has photos/videos (upload, media library, YouTube or Cloudinary link), bed, description and amenities. The property page shows room cards with a gallery (thumbnails) and lets one guest book several rooms at once.

## Booking desk (walk-in and phone bookings)
ERP > New booking. Customer, item, rooms with quantities and price override, extra services and food (catalogue: ERP > Services & food), advance payment (cash, or bKash/Nagad/bank with Transaction ID), who received it and who handles it. In the bookings list the eye icon opens and edits a booking, the printer icon opens the invoice.

## Invoices
A4 print and PDF, office copy, customer copy or both. Four templates; the default is "Signature" (Settings > Invoice). Rooms, services and food are printed as separate small sections.

## Questions on packages
Every package page has "Ask a question" (phone required). Questions land in ERP > Enquiries and are assigned automatically to the least busy support or reservations staff member (switch off in Settings > Office & team).

## Attendance
Dashboard: "I'm in" and "Leaving now". ERP > Attendance shows the month for everyone (heads) or yourself, with late days and absences counted. Office start time, grace minutes and weekly off days: Settings > Office & team. Heads can click a day to mark leave or fix times.

## Offer popup
ERP > Offers > an offer > "Show as popup after the logo intro". First-time visitors see it once, after the logo animation, for 7 to 10 seconds (Settings > Appearance). It has a close button and a button to the offer page.

## Hero section
ERP > Hero section. Sliding photos (add, hide with the eye icon, reorder, rename) or a cinematic background video: a YouTube link, a Cloudinary/.mp4 link, or an upload up to 200 MB. The video plays muted, loops and covers the whole section; a cover picture shows while it loads. Badge, headline, subheadline, search box and photo dots each have an eye icon to show or hide them. A hidden headline is still read by Google.

Large uploads: the server limit is the UPLOAD_MAX_MB / video setting (Settings > Media, default 200 MB) and the hosting's own request limit. Cloudinary's free plan stops at 100 MB per video. For big drone videos, YouTube is the most reliable and fastest for visitors.

## Customize
ERP > Customize. Eight colour themes or your own two colours (main and button); shades are generated and white text readability is checked. Header main button label and link, and the "My booking" link label and show/hide.

## Reports
ERP > Reports (owner and accounts). Per month: bookings, booked value, verified cash received, expenses, cash minus expenses; money still to collect across all bookings; trips leaving in the next 7 days with call buttons; best sellers; bookings per staff member and per channel.

## Google Sheets (two-way)
Room availability pulls from the partner's sheet every few minutes while people browse (default 5 for new sources, "Sync now" for instant). Website and ERP bookings are written back to the sheet only when a Google service account is saved and the sheet is shared with that service account email as **Editor**. Without it the site still reads the sheet; it just cannot write.
