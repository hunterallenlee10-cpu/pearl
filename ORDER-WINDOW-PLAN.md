# The Order Window: build plan

Spec: [BUILD-SPEC.md](BUILD-SPEC.md). Branch: `feature/order-window` from `0eaf9e7`. Tick as each phase lands (commit + `npm run check`).

- [x] 1. Spec and plan: BUILD-SPEC.md, AGENTS.md section, branch, plan file, versions printed
- [x] 2. Data layer: Supabase migrations, RLS, stock reservation function, seed, `src/lib/drops.ts` with tests
- [x] 3. Shop page: pickup tickets, product grid, options sheet, notify block, basket; screenshots; independent review 1
- [x] 4. Checkout: Stripe Checkout (test mode), webhook, orders, confirmation stamp, `.ics`, cancel and refund, `at_pickup`
- [x] 5. Emails and texts: Resend templates, reminders, unsubscribe, preferences page; Twilio behind its keys
- [x] 6. Dashboard: auth, Today, Drops, Orders, Bake list (print), Menu with uploads, People CSV, Quotes, Settings
- [x] 7. Wiring: homepage teaser, nav dot, `/order` redirect, fallbacks, cron, robots and sitemap, `/privacy`, QR code
- [x] 8. End-to-end tests (Playwright)
- [x] 9. Docs: SWITCH-FROM-OVENBELL.md, DEMO-SCRIPT.md, README, HOW-TO-UPDATE-THE-MENU.md, CONTENT-TODO.md
- [x] 10. Independent review 2, fact audit, Lighthouse, push, pull request, preview URL

## Versions (printed at phase 1)

Next.js 16.4.5 · React 19.3.1 · Tailwind CSS 4.3.5 · TypeScript 6.0.3 · Zod 4.6.7 · Resend 6.37.0 · Vitest 5.1.0 ·
@supabase/supabase-js 2.120.0 · @supabase/ssr 0.12.7 · Supabase CLI 3.5.0 · Stripe SDK 23.2.0 · @playwright/test 1.63.0

## Notes and decisions

- Hosted Supabase project could not be created: the organisation's free-tier limit (2 active projects) is reached, and
  pausing or deleting another project is not ours to decide. Development and tests run on the local Supabase stack
  (`supabase start`); Hunter applies the migrations to a hosted project with `npx supabase db push` (see README).
- No `STRIPE_SECRET_KEY` or Stripe CLI login in the build environment, so drops default to `at_pickup` until keys exist,
  and the webhook is exercised with signed test payloads.

### Phase 3: independent review 1

Score 79/100 (design 32/40, usability 22/30, creativity 17/20, content 8/10). The three weakest things and the fixes, applied once:

1. Phones showed no bread on the first screen. The jump links are now one sideways-scrolling row and the top signup block is compact on phones.
2. Card buttons were two styles. Every card action is now the filled button ("Add · $10", "Choose options · $11" as in the spec), long descriptions get a "Details" link to the sheet, and cards fill their grid cells so buttons line up.
3. Totals and allergens were hidden. The basket's sticky button now reads "Continue · $18.00", the sheet shows pickup, allergens and the cancel line on a kraft card above the options with a fade above the sticky bar, and the sheet focuses its heading (no gold ring on Close).

Also fixed from the screenshots: the floating basket button sat above the product sheet (sheet and drawer now render in a portal), and basket lines squeezed item names on phones (now two rows).
The footer credit is guarded by the audit and kept byte-for-byte as Hunter wrote it.

### Phase 4: checkout

- `/pre-order/checkout`: steps 2 (your details) and 3 (payment); step 1 is the basket drawer. Prices are re-read from the database on the server; the browser only sends item, options and quantity.
- One checkout covers every basket; `place_order` splits it into one order per pickup and puts the tip on the earliest one.
- Card payments go through Stripe Checkout in test mode (tip as its own line, metadata with the checkout group, 31 minute expiry; the stock hold lasts 35). Without `STRIPE_SECRET_KEY`, every drop takes orders to pay at pickup.
- Webhook `src/app/api/stripe/webhook/route.ts`: signature checked, repeat deliveries skipped (`processed_events`), paid and expired handled. The thanks page also asks Stripe directly in case the webhook is slow.
- `/pre-order/thanks?ref=…`: stamped ticket per pickup, order number, items, `.ics`, directions, cancel (automatic refund before the cut-off).
- There is no Stripe account or CLI in this environment, so `scripts/fake-services.mjs` stands in for the Stripe API locally (and for Resend and Twilio from phase 5) (test mode only, signs webhooks the same way). Verified: pay at pickup, card with a $2 tip, refund on cancel, bad signature (400), duplicate event, expired checkout releasing stock.

### Phase 5: emails and texts

- Templates in `src/lib/email/templates.ts` (HTML and text, her colours): confirmation with one `.ics` per pickup, new order alert to the notification email in Settings, pickup reminder (evening before, optional morning of), cancellation and refund (customer and baker), announcements with one-click unsubscribe (`List-Unsubscribe` + `List-Unsubscribe-Post`) and a preferences link, quote reply with deposit link.
- Every email and text goes through `src/lib/messaging.ts` into the `messages` outbox, de-duplicated per order or announcement. Without `RESEND_API_KEY` they are logged as skipped; orders are never lost.
- Texts only with consent: marketing texts need the signup consent; reminder texts need the checkout box (stored as its own consent with the exact wording). Twilio only when its three keys are set. `/api/twilio/inbound` checks Twilio's signature; STOP turns off all texts including reminders on placed orders, START turns them back on, HELP answers.
- `/preferences?token=…` and `/api/unsubscribe` (GET link and one-click POST).
- Jobs in `src/app/api/cron/[job]` with `vercel.json`: tick (daily since phase 7, see below), weekly drop creation (next two Wednesdays, as scheduled), reminders at both UTC offsets acting only at 5 PM / 6 AM Eastern. All protected by `CRON_SECRET`.
- Checked locally against `scripts/fake-services.mjs` (stands in for Resend and Twilio too): emails with attachments, reminder emails and texts once per order, STOP, HELP, bad Twilio signature (403), one-click unsubscribe.

### Phase 6: dashboard

- `/admin/login`: email a 6-digit code (or tap the link in the same email) through Supabase Auth; only `ADMIN_EMAILS` get an email, everyone sees the same answer. `src/proxy.ts` refreshes the session on `/admin`; `requireAdmin()` runs on every page, `assertAdmin()` in every action and export route, and only then does the server use the service role. The sign-in email template is `supabase/templates/magic_link.html` (paste it into the hosted project too).
- The public nav and footer step aside on `/admin` through CSS (`body:has([data-admin-shell])`); the site's own files are unchanged.
- Phone-first: bottom tabs (Today, Drops, Orders, Menu, People), Bake list, Quotes and Settings in the header. Every page passes axe with no serious or critical issues (checked at 390px).
- Today: next pickup, counts, pickup list with search ("Picked up", "Undo", "Paid"), bake list, "Message everyone picking up" (running late, editable), nudge when an open drop hasn't been announced.
- Drops: list, two-month calendar, new, from template, duplicate (a week later, as draft), edit with items (price override and limit), open, close, schedule, draft, archive, preview as customer. Opening shows "Tell your {count} subscribers?" with an editable message; what was sent stays listed on the drop. A form left open can't undo an "Open now".
- Orders: filters, search, detail with emails and texts sent, mark picked up / paid at pickup, cancel (card refunds in full through Stripe), CSV export. Bake list: totals per product and option, packing view by customer, one-page print.
- Menu: edit everything, options, allergen chips (shown only once confirmed), example-photo tag, uploads shrunk in the browser then cropped to 4:5 WebP by sharp with EXIF removed (checked: 1200×1500, no EXIF).
- People: list, filters, detail with consent history, stop emails or texts on request, notes, CSV import with column mapping (email consent only when the file says so; text consent is never imported), CSV export (formula-safe).
- Quotes: reply with price and optional deposit; with Stripe a payment link goes in the email (checked against the fake Stripe), without it the email says to pay at the stand. Settings: pickup place, reminders, notification email, tip buttons (the basket and checkout use them), status cards for Stripe, texts and email.
- `/privacy` (plain words) added early because `/preferences` links to it.

### Phase 7: wiring

- Homepage `PreorderTeaser` reads the open drops (cached, refreshed on every dashboard change): the soonest drop as its pickup ticket, any others as "Also open" rows with their countdowns, then "Never miss the next drop.". With nothing open it shows the Cinnamon Roll Cake and the signup. Without the database the old `preorders.ts` campaign still shows while it runs. The nav dot already followed the open drops.
- `/order` is a permanent redirect to `/pre-order` (`next.config.ts`). `public/order-qr.svg` (`npm run qr`) points at the current Vercel address; run it again with the real domain before anything is printed.
- `robots.txt` (once `NEXT_PUBLIC_SITE_URL` is set) keeps out `/admin`, `/preferences`, checkout, thanks and `/api/`; the sitemap adds `/privacy` and leaves those out. Every `/admin` response carries `X-Robots-Tag: noindex`. The audit now checks the redirect, the dashboard's noindex and sign-in redirect, robots and the sitemap.
- The `/pre-order` share image names what is open. Uploaded photos are allowed from Supabase Storage in `next/image`; server actions accept 4 MB (photos are shrunk in the browser first).
- Cron: every job now runs once a day, because the Vercel Hobby plan rejects anything more often and the preview would fail to deploy. Nothing depends on the old 15-minute tick: `place_order` and the shop check drop times themselves, and stock held by an unpaid checkout counts only until it expires. On Pro, `/api/cron/tick` can go back to `*/15 * * * *`.

### Phase 8: end-to-end tests

- `npm run db:start` once, then `npm run e2e`. `e2e/serve.mjs` resets the local database, seeds her menu, moves the two seeded drops around today's date (so the suite works on any day), gives the bread bowl a limit of 1, starts the Stripe/Resend/Twilio stand-ins on their own port, builds the site and starts it on port 3100.
- `e2e/order-window.spec.ts`, in order: she signs in with the 6-digit code from the email (read from Mailpit); she opens the Christmas Eve drop from the dashboard; a customer uses `/order`, adds sandwich bread with cinnamon swirl (2), Classic Sourdough in a loaf shape and cookies from the Christmas Eve drop, sees "across 2 baskets", pays $64.00 on the test card page and lands on the stamped thanks page (two orders, $34 and $30, both paid; confirmation email with two calendar files); she finds both orders, the bake list reads "Organic sourdough sandwich bread: 2 (cinnamon swirl: 2)" and "Classic Sourdough: 1 (loaf shape: 1)", she marks the Wednesday order picked up and cancels the Christmas Eve one (refunded $30.00, refund recorded in Stripe); two people race for the last bread bowl and the second gets "Sourdough bread bowl just sold out" with no order made, and the shop then shows it sold out; the anon key reads nothing from orders, order items, customers, consent, checkouts, messages or quotes and can't insert a customer; all 16 dashboard pages pass axe (WCAG 2.2 AA tags) with no serious or critical issues at 390px.
- Fixed from the suite: the drop preview page had no h1; picked-up rows on Today were faded below 4.5:1 contrast (now a tinted row with a tick).
- Stripe CLI isn't available here, so payments run against `scripts/fake-services.mjs`, which signs its webhooks exactly as Stripe does (test mode, no network).

### Phase 9: docs

- `SWITCH-FROM-OVENBELL.md`: "Before the switch" setup for Hunter (Supabase project and `db:push`, seed, the sign-in email template, redirect URLs and custom SMTP through Resend, Resend domain, Twilio with 10DLC, Vercel plan, preview sharing), then the eight switch steps from the spec, then what to check if something goes wrong.
- `DEMO-SCRIPT.md`: prep, the five-minute walkthrough on her phone (order with the cinnamon swirl, test card, stamped ticket, emails, dashboard sign-in, bake list, opening a drop with the subscriber prompt, cancel and refund), and the side-by-side with `[CONFIRM: her current monthly fee]`.
- `README.md` (Order Window overview, local database, commands, every environment variable, where things live, deploying and cron), `HOW-TO-UPDATE-THE-MENU.md` (pre-order menu in the dashboard; the weekend sheet unchanged), `.env.example` (all keys, grouped and explained), `CONTENT-TODO.md` regenerated (30 placeholders). `npm run audit:content` now points at the real audit script.

### Phase 10: review 2, fact audit, Lighthouse

Review 2 (independent, 18 screenshots at 375 and 1440: shop, sheet, basket, both checkout steps, confirmation, dashboard
Today and Bake list): 76/100 (design 31/40, usability 22/30, creativity 16/20, content 7/10). Fixed once:

1. Dashboard hard to scan on the day. Today's bake card and pickup list put the quantity first, with options on their
   own muted line; several unannounced drops share one banner instead of stacking; "1 order" reads right; the cards no
   longer stretch to match the pickup list. The Bake list rows are bigger (quantity in large type, name in bold).
2. Phone shop too long before the bread, and the jump links hid that they scroll. Photos are 4:3 on phones (4:5 from
   tablet up), and the jump-link row fades at its right edge on phones.
3. Small things: the "Confirmed" stamp clipped on the ticket stub (now sits in the stub's flow), and the checkout
   summary had no total (now shows tip and total, and "One payment for 2 pickups" when there are two).

Not changed: her own wording ("Pre cut"), the ticket's "Order by ·" labels from the spec, and the site's footer and
open/closed pill (existing site, not ours to redesign). The reviewer's "missing footer" on desktop was the site's
curtain footer, which full-page screenshots don't capture.

Fact audit (every visible string on the shop, sheet, basket, checkout, thanks and dashboard compared with BUILD-SPEC.md
section 3): no price, time, item or allergen differs from the spec, and no `[CONFIRM]` item is shown as fact. Fixed: a
doubled colon in the allergen line. Pre-existing site copy (cake builder, past specials) left as it was.

Lighthouse 13.7.0, mobile, `/pre-order`, production build:

| Mode                                   | Performance | Accessibility | Best Practices | SEO | LCP   | CLS | TBT    |
| -------------------------------------- | ----------- | ------------- | -------------- | --- | ----- | --- | ------ |
| Pre-launch (no `NEXT_PUBLIC_SITE_URL`) | 100         | 100           | 100            | 69  | 1.1 s | 0   | 40 ms  |
| Launched (`NEXT_PUBLIC_SITE_URL` set)  | 98          | 100           | 100            | 100 | 1.1 s | 0   | 160 ms |

The pre-launch SEO score is the `noindex` on purpose: search engines are kept out until her domain is set.
