# Team tasks, enquiry assignment, team board and trip PDF

Added in round 4. Turn it on by importing `database/migrations/008_tasks_team.sql` in phpMyAdmin
(safe to run more than once). New installs get the same tables from `database/schema.sql`.

## Who can do what

| Action | Owner (super admin) / Admin | Everyone else on the team |
|---|---|---|
| Give work to others (tasks, enquiries, bookings, dream tours) | Super admin; anyone with the permission "Give work to others" | No, only to themselves |
| See every task ("Whole team" tab) | Yes | Only tasks given to them or by them |
| Start / finish a task | If it is theirs | If it is theirs |
| Edit, re-assign, cancel or delete a task | Yes | Only tasks they created (re-assign needs admin) |
| Post own status (where I am, what I am doing) | Yes | Yes |
| See the team board | Yes | Yes |
| See GPS map links | Yes | Only their own |

## Where things are in the ERP

- **Tasks** (`/erp/tasks`, sidebar "My tasks" with a count): give a task, set priority and due date,
  open a task to start it, add progress notes and mark it done. Overdue tasks are flagged.
- **Tasks on a booking or enquiry**: the booking and enquiry pages have a Tasks card with
  "Give a task for this", so the task links back to that booking or enquiry.
- **Enquiry assignment**: the enquiry list has an "Assigned" drop-down on every row, and a filter
  for a member or "Not assigned yet". Each change is written to the enquiry timeline.
- **Team board** (`/erp/team`): one card per person with where they are (office, field work,
  client meeting, on tour, remote, leave, off), location text, what they are working on, when they
  last updated, open/overdue task counts, enquiries and bookings they handle. Updates older than
  8 hours are marked as old. The dashboard shows "My work" and, for owner/admin, "Team right now".
- **Profile** (`/erp/team/{id}`, also from My account): status form, profile photo, designation,
  mobile, status history, open tasks and recent work. Starting or finishing a task posts a status
  automatically ("Working on: …" / "Finished: …").

GPS is optional. The person ticks "Share my GPS location" and the browser asks permission. It only
works over HTTPS, and only the owner/admin and the person see the map link.

## Trip plan and PDF

- On a booking, fill **Trip plan for the guest** (pickup point and time, hotel or ship, guide
  contact). It shows on the guest's booking page.
- The invoice has an extra **Full trip details** page: the trip plan plus the package's highlights,
  day-by-day plan, what is included and not included, documents needed (visa) and the package
  description. In the ERP invoice toolbar choose "Include full trip details" or "Invoice only".
- **Download PDF** (ERP invoice page and the guest's booking page) saves an A4 PDF file directly.
  The PDF is made in the browser as images of the pages, so Bengali text looks exactly as on screen,
  but the text in the PDF cannot be selected or searched. Print → "Save as PDF" still works and
  gives selectable text.

## Tables

- `tasks`: title, details, assigned_to, created_by, priority, status, due_date, optional link to a
  booking or enquiry, started/completed times.
- `task_comments`: progress notes and automatic history (status changes, re-assignments).
- `staff_status`: one row per update (presence, location, note, task, optional lat/lng). The board
  shows the latest row per person; older rows are the history.
- New columns: `users.avatar`, `bookings.trip_plan`.

## Assigning, updates and office attendance (migration 025)
- Enquiries and bookings are given to a person from the list or the detail page. That person gets a popup and a phone notification and sees the work on the dashboard.
- Task updates (note and percentage) can be added any number of times by the person doing the task, the person who gave it and admins. The newest one shows in every task list.
- Attendance > **Office location** (admins): paste a Google Maps link or coordinates and set the range in metres. Until it is set, clocking in works from anywhere.
  - Inside the range: counted at once. Outside: saved in red as "Outside" and not counted; the person can clock in again at the office the same day.
  - While someone is clocked in and the ERP is open, their distance is checked every 5 minutes. More than 60 minutes outside clocks them out at the time they left (server check every minute). A browser cannot report a location while the ERP is closed.
  - A GPS reading worse than 500 m is refused; up to 50 m of its error margin is given to the person.

## Forgotten PIN or password

- **Super admin, signed in**: My account > "Forgot your PIN / password?" sets a new one without the old one. Other devices are signed out and
  other super admins get an alert. Nobody else can do this (the API answers 403).
- **Staff**: "Forgot your PIN or password?" on the sign-in page, or My account > "Ask for a new PIN or password". The request reaches super
  admins only (popup, phone push, badge on Staff & permissions), never Telegram. The sign-in page answers the same for unknown people.
- **Accepting**: Staff & permissions > New PIN or password requests > type or make a PIN/password, hand it over in person. The person is signed
  out everywhere and signs in with the new one.
- If `ERP_OWNER_PIN` is set on the host it keeps working after a reset. Remove it in Hostinger if someone else may know it.
