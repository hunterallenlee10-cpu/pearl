# Pearl Bakery website

Sourdough farmstand in Leonardtown, MD: 40960 Medley's Neck Rd, Saturdays & Sundays from 9 AM until sold out or sunset.

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · GSAP + ScrollTrigger · Lenis · Vercel.
**The Order Window** (her own pre-order shop and dashboard): Supabase (Postgres, Auth, Storage) · Stripe Checkout ·
Resend · Twilio (optional) · Vercel Cron · Zod · Vitest · Playwright.

## The Order Window in one minute

- **Customers** order from `/pre-order` (short link `/order`): pickup tickets per drop, a basket per pickup, one
  checkout that pays for all of them through Stripe Checkout (or "pay at pickup" when she chooses), a stamped
  confirmation with a calendar file, email confirmation and reminders, and "Never miss the next drop." signups
  (email, and texts only with ticked consent).
- **She** runs everything from `/admin` on her phone: Today (who's picking up, what to bake), Drops, Orders, Bake
  list (prints on one page), Menu (photos, options, allergens), People (subscribers, CSV import/export), Quotes
  (custom cakes with deposit links) and Settings. Sign-in is a code or link sent to her email.
- **Nothing breaks without the services.** No database: the shop shows the Wednesday menu from
  `src/content/shop-menu.ts` and orders arrive as emailed requests, like before. No Stripe: every drop takes
  payment at pickup. No Resend: emails are logged as skipped and orders are still saved. No Twilio: no texts.
- How to switch her over: [SWITCH-FROM-OVENBELL.md](SWITCH-FROM-OVENBELL.md). The walkthrough to show her:
  [DEMO-SCRIPT.md](DEMO-SCRIPT.md). Build notes and decisions: [ORDER-WINDOW-PLAN.md](ORDER-WINDOW-PLAN.md).

## Run it locally

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. For the shop and dashboard you also need the local database (Docker):

```bash
npm run db:start
```

```bash
npm run seed:ovenbell
```

`db:start` prints the local URL and keys; put them in `.env.local` (see `.env.example`) with
`ADMIN_EMAILS=you@example.test`, then sign in at http://localhost:3000/admin. Sign-in emails land in Mailpit at
http://127.0.0.1:54324. Other commands:

| Command                                                       | What it does                                                                                |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `npm run build` / `npm start`                                 | Production build / serve it                                                                 |
| `npm run check`                                               | Everything below plus the content and safety audit (run before every commit)                |
| `npm test`                                                    | Unit tests (pricing, drop times, stock, CSV, emails, the status pill and more)              |
| `npm run e2e`                                                 | Playwright end-to-end suite (needs `npm run db:start`; resets the local database)           |
| `npm run db:start` · `db:stop` · `db:reset` · `db:push`       | Local Supabase stack; `db:push` applies `supabase/migrations/` to the linked hosted project |
| `npm run seed:ovenbell`                                       | Load her menu, both drops and the weekly Wednesday template (`-- --reset` to overwrite)     |
| `npm run qr`                                                  | Make `public/order-qr.svg` for the `/order` link (run again once the domain is set)         |
| `npm run lint` · `npm run typecheck` · `npm run format:check` | Code checks                                                                                 |
| `npm run photos:fetch`                                        | Download the original photos from Drive into `_source-photos/` (folder must be link-shared) |
| `npm run photos:process`                                      | Turn originals into web images (`public/images/`) + `src/data/images.json`                  |
| `npm run logo`                                                | Re-trace the logo SVGs and favicons from the original artwork                               |
| `npm run todo`                                                | Regenerate `CONTENT-TODO.md` from every placeholder in the code                             |

## Environment variables

Copy `.env.example` to `.env.local` for local work; set the same keys in Vercel → Settings → Environment Variables.
Every service is optional: each part of the site turns on when its keys are there.

| Variable                                                    | Needed?          | What it's for                                                                                                                                                         |
| ----------------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`                                      | Yes, for launch  | The real domain: canonical links, sitemap, social previews and links in emails. **Until it's set, the site asks search engines not to index it** (pre-launch safety). |
| `WEEKEND_MENU_CSV_URL`                                      | Optional         | Google Sheet published as CSV for the "This Weekend" board. See [HOW-TO-UPDATE-THE-MENU.md](HOW-TO-UPDATE-THE-MENU.md).                                               |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | For the shop     | Her Supabase project (Project Settings → API). The anon key can read nothing: every table has row level security and no public policies.                              |
| `SUPABASE_SERVICE_ROLE_KEY`                                 | For the shop     | Server only. Used by the shop and, after the admin check, the dashboard. Never give it a `NEXT_PUBLIC_` prefix.                                                       |
| `ADMIN_EMAILS`                                              | Optional         | Who can sign in to `/admin`, comma separated. Default `pearlbakerymd@gmail.com`.                                                                                      |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`                | For card payment | Her Stripe account. Test keys (`sk_test_`) until launch. Without them every drop takes payment at pickup.                                                             |
| `STRIPE_LIVE_APPROVED`                                      | At launch        | `yes` lets a live key work. A live key without it is ignored, so a pasted live key can't take money by accident.                                                      |
| `RESEND_API_KEY`, `RESEND_FROM`                             | For emails       | Order emails, reminders, announcements, request forms. `RESEND_FROM` needs her domain verified in Resend.                                                             |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`    | Optional         | Texts (pickup reminders and drop announcements, only to people who ticked consent). All three or none.                                                                |
| `CRON_SECRET`                                               | For the shop     | Any long random string; protects the scheduled job routes.                                                                                                            |

Local testing only (never in Vercel): `STRIPE_API_BASE`, `RESEND_BASE_URL`, `TWILIO_API_BASE` (point at
`scripts/fake-services.mjs`) and `ALLOW_TEST_CLOCK`.

## Where things live

```
src/content/        everything a non-developer edits
  business.ts       address, phone, hours, payment, statusOverride (closures), domain
  menu.ts           full rotating menu + "This Weekend" fallback
  preorders.ts      Cinnamon Roll Cake copy, past specials, the old campaign (used only without the database)
  shop-menu.ts      her pre-order menu as first loaded (the seed); after that she edits it in the dashboard
  testimonials.ts   customer quotes
  timeline.ts       the story timeline
  faq.ts            Visit page questions
src/data/image-meta.ts   alt text + crop for every photo used
src/components/sections/ one file per homepage section (reorder them in src/app/page.tsx)
src/app/pre-order/  the shop, checkout and thanks pages
src/app/admin/      the dashboard (pages in (dash)/, server actions in actions/)
src/app/api/        Stripe webhook, Twilio replies, unsubscribe, scheduled jobs (cron)
src/lib/            drops, orders, pricing, emails and texts, dashboard data
supabase/           migrations (tables, row level security, stock functions) and the sign-in email template
e2e/                Playwright suite
scripts/            seed, audit, fake Stripe/Resend/Twilio for tests, photo pipeline, logo tracer, QR code
```

## Common jobs

**Update the weekend menu** → see [HOW-TO-UPDATE-THE-MENU.md](HOW-TO-UPDATE-THE-MENU.md).

**Closed this weekend?** In `src/content/business.ts` set
`statusOverride: { label: "Closed this weekend: see you 12/5!", until: "2026-12-01" }`. The status pill shows it
until that date (Eastern time), then goes back to normal by itself.

**Pre-orders** are run from the dashboard (`/admin` → Drops): new drop or "from template", pick items and
limits, set the order-by and pickup times, "Open now", then tell subscribers. The Wednesday drop is created
from its template automatically every day for the next two weeks (as "scheduled", so she can edit it first).

**Swap or add a photo:**

1. Put the original JPEG in `_source-photos/<folder>/` (the 7 folders from Drive).
2. Add an entry to `src/data/image-meta.ts` keyed by the filename (without `.jpg`): real alt text, and
   optionally `position` (what to keep in frame when cropped) and `era` (`"past"` for the original trailer).
3. Run `npm run photos:process`, then use it with `<Img id="your-file-name" … />`.
   Trailer photos are marked "past" and the site refuses to use them for "where to go today".

**Tweak the photo grade:** edit `scripts/grade.config.mjs`, preview with `npm run photos:process -- --preview`,
then run `npm run photos:process -- --force`.

## Deploying

The site is a standard Next.js app on Vercel. Every push to a branch creates a preview; production deploys
from the production branch. Setting up her own Supabase, Stripe, Resend and Twilio accounts, the webhooks and the
sign-in email is a checklist in [SWITCH-FROM-OVENBELL.md](SWITCH-FROM-OVENBELL.md) ("Before the switch").

Scheduled jobs are in `vercel.json` and run once a day each (the Hobby plan allows nothing more often):
housekeeping, creating the next Wednesday drops, and the pickup reminders at 5:55 PM and 6:30 AM Eastern (two
entries each, one per daylight-saving offset; the route acts only at the right Eastern hour).

## Content still to confirm

See [CONTENT-TODO.md](CONTENT-TODO.md). Nothing unconfirmed is shown as fact on the site.
