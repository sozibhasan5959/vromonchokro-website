# Website visitors (migration 028)

ERP > Website visitors. The super admin sees it; for others open the section "Website visitors" in Staff & permissions.

- **Live now**: people with a page open in the last 60 seconds and the page they are on. Refreshes every 10 seconds.
- **Today, yesterday, this month, last month**, presets up to 12 months, and any dates. Chart by hour, day or month.
- **Visitors**: IP address, device, browser, where they came from, pages opened. Open one to see the pages in order.
- CSV export per day and per visitor.

How it counts: the page itself sends a small message when it opens (`/api/public/seen`), every 25 seconds while it is in front, and when it is left.
Rows are in `site_visits` and kept for 2 years. Nothing is estimated and there is no sample data.

- A visitor is a browser (random id in its local storage). The same person on two phones is two visitors.
- A new visit starts after 30 minutes away.
- Not counted: search robots, people signed in to the ERP on that device, browsers with JavaScript off or a blocker that stops the message.
- Counting starts on the day this was deployed. There are no numbers from before.
- IP addresses are personal data. Say in the privacy policy page that they are stored.
