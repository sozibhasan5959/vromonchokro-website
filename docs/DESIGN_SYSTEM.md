# Design system

Direction: **logo navy and red**. The colours are taken from the logo file (VromonChokro.ai): deep navy **#1D2142** (CMYK 98/94/40/43) carries the brand, the red of the logo's "ণ" **#ED1C24** (CMYK 0/100/100/0) is the accent, river teal for secondary information, warm paper backgrounds. Photography carries the emotion; the interface stays calm, structured and readable in Bengali. The reference sites were studied for information architecture only; layout and styling are original.

The logo is never redrawn or recoloured. It is a white mark, so it always sits on the logo navy or on darkened photography.

## Tokens (`src/app/globals.css`, Tailwind v4 `@theme`)

| Token | Value | Use |
| --- | --- | --- |
| `forest-950` | `#121530` | Footer, admin sidebar, darkest text on light |
| `forest-900` | `#1d2142` | Logo navy: header, primary buttons, headings |
| `forest-800 … 50` | | Navy hover states and tints (`#272c57` … `#f1f2f8`). The token names stay "forest" so no component changed. |
| `ember-600` | `#ed1c24` | Main call to action ("Plan a trip", "Send enquiry"), prices |
| `ember-700` | `#c4141b` | CTA hover, error text |
| `river-800 … 50` | | Secondary info, scheduled badges, notices |
| `paper` | `#fbfaf7` | Page background |
| `sand-100 … 300` | | Section bands, borders, admin background |
| `ink-900 … 100` | | Text scale and hairlines |
| `--radius-card` | `0.625rem` | Cards, panels |
| `--shadow-lift` | | Hover elevation on cards |

Contrast: body text `ink-900`/`ink-700` on paper and white on `forest-900`/`ember-600` meet WCAG AA.

## Typography

- **Hind Siliguri** (400–700) for all Bengali and body text. Self-hosted via `@fontsource`, so no request to Google Fonts and no layout shift.
- **Bricolage Grotesque** (variable) for Latin display: large numbers, prices, stats, 404.
- Bengali needs more line height: body 1.75, headings 1.25–1.35. Bengali digits are used on the Bengali site (`digits()` helper).

## Layout

- `.container-x`: max 80rem with fluid side padding.
- Breakpoints follow Tailwind (`sm` 640, `md` 768, `lg` 1024, `xl` 1280). Checked at 320, 375, 768, 1024, 1440.
- Sections alternate paper / sand bands. Home section order comes from the homepage builder.

## Components (`src/components/site/`)

- **Header:** announcement strip with language switch; sticky header, transparent over the home hero until scroll; dropdowns from the menu table; full-screen mobile sheet; skip link.
- **HeroSlider:** cross-fade, large place name, pauses on hover, respects reduced motion. **SearchDock** floats over the hero on tablet and desktop, sits inline on mobile.
- **Cards:** `TourCard`, `PropertyCard` (wide variant), `EventCard` (date block, "ended" badge), `DestinationTile`, `VisaRow`, `PostCard` (large/horizontal). One price component handles BDT/USD and "price on request".
- **BookingAside:** sticky price + enquiry form on desktop, bottom action bar on mobile; closed state for past events.
- **Forms:** labelled fields, inline errors, honeypot, success panel with reference number and WhatsApp hand-off; always states that an enquiry is not a confirmation.
- **Gallery:** grid with an accessible dialog lightbox. **FaqList:** native `<details>`.
- **WhatsAppFab:** floating WhatsApp button.

## Admin (`src/components/admin/`)

Same palette, denser. Dark navy sidebar, sand background, white cards. Status badges: published = forest, draft = sand, scheduled = river, new enquiry = ember. Forms put content on the left and publishing/meta on the right, with a Bengali/English tab switch and a live Google preview for SEO fields.

## Motion and accessibility

- Short fades and lifts only; everything respects `prefers-reduced-motion`.
- Visible focus rings, `aria-current` on navigation, `aria-live` for form results and toasts, landmarks and a skip link, alt text from the media library, `lang` set per locale (`bn-BD` / `en`).
