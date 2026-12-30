# Dream tours, tour plans and staff permissions

## 1. The guest's side

- Homepage section "Custom tour" (`home_sections` key `dream_tour`: text, photo, on/off and position in ERP > Homepage).
- `/bn/plan-trip` and `/en/plan-trip`: four steps (where, when and who, travel and stay, budget and contact). `?q=Sajek` opens it with the place chosen. `?service=air` still shows the ordinary enquiry form for air ticket fares.
- `?region=international` or `domestic` sets the form for abroad or Bangladesh. Details: `docs/WEBSITE_CMS.md`.
- Saved by `POST /api/public/dream-tour` in `tour_requests`, never in `enquiries`. Reference `DT-yymmdd-XXXX`.
- One Telegram message, one ERP popup and one phone notification go out for each request, to everyone who has the section "Dream tours & plans".

## 2. ERP > Dream tour requests (`/erp/custom-tours`)

- List by status: New, Making the plan, Plan sent, Guest agreed, Booked, Closed.
- One request = one sheet (route, facts, the guest's own words), also as PDF.
- "From WhatsApp or phone": staff paste the message and fill in what they know. Only the name is needed.
- "Make tour plan" starts a plan with the route, dates, people, days and questions filled in.

## 3. ERP > Tour plans & quotations (`/erp/plans`)

- Prices: search our own rooms, services and saved prices, or write a line. Amount = how many × times × price.
- "Keep this price for next time" saves a line in `plan_prices`.
- "Our cost" is for staff. It never leaves the server for the guest (`guestView` in `src/lib/dream.ts`).
- "What the guest sees": every price, one sum per part, or only the total. Hidden prices are not in the page source either.
- Paste a WhatsApp message under "Answers": numbered lines and lines with a question mark become questions. A question without an answer is not printed.
- What a new plan starts with (days the price holds, advance, terms, note): Settings > Tour plans.
- PDF and print: A4, laid out page by page in the browser (`PlanPaper`).
- "Send on WhatsApp" or "Copy link" marks the plan as sent. Until then the link gives 404.
- Guest page `/bn/plan/<token>`: read, PDF, agree, ask for a change. Not indexed.
- "Make booking" creates one ordinary booking (type custom, price = plan total, minimum payment = the advance percent). Payment, invoice and check-in then work as for every booking. Needs the Bookings section too.

## 4. Staff permissions (ERP > Staff & permissions, super admin only)

- Every person has the sections of their role, or exactly the sections ticked for them (`users.sections`). One section only is possible.
- A closed section is not in the menu, its pages do not open and its API answers 403 (`src/lib/sections.ts`, `mayOpen` in `src/lib/server/auth.ts`).
- "Give work to others" is a permission of its own. Without it nobody but the super admin can assign enquiries, bookings, requests or tasks to another person.
- The super admin can let a person open some sections for others (`users.grants`). That person gets the page "Open sections" with only those sections.
- PIN and password are set by the super admin only. Other staff do not see these settings or their log entries.
- Backup download is for the super admin only.

Tables: migration `026_dream_tours_permissions.sql`. Tests: `tests/e2e/dream.spec.ts`, `tests/e2e/permissions.spec.ts`.
