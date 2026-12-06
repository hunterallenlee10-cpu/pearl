# The Order Window: build plan

Spec: [BUILD-SPEC.md](BUILD-SPEC.md). Branch: `feature/order-window` from `0eaf9e7`. Tick as each phase lands (commit + `npm run check`).

- [x] 1. Spec and plan: BUILD-SPEC.md, AGENTS.md section, branch, plan file, versions printed
- [x] 2. Data layer: Supabase migrations, RLS, stock reservation function, seed, `src/lib/drops.ts` with tests
- [x] 3. Shop page: pickup tickets, product grid, options sheet, notify block, basket; screenshots; independent review 1
- [x] 4. Checkout: Stripe Checkout (test mode), webhook, orders, confirmation stamp, `.ics`, cancel and refund, `at_pickup`
- [ ] 5. Emails and texts: Resend templates, reminders, unsubscribe, preferences page; Twilio behind its keys
- [ ] 6. Dashboard: auth, Today, Drops, Orders, Bake list (print), Menu with uploads, People CSV, Quotes, Settings
- [ ] 7. Wiring: homepage teaser, nav dot, `/order` redirect, fallbacks, cron, robots and sitemap, `/privacy`, QR code
- [ ] 8. End-to-end tests (Playwright)
- [ ] 9. Docs: SWITCH-FROM-OVENBELL.md, DEMO-SCRIPT.md, README, HOW-TO-UPDATE-THE-MENU.md, CONTENT-TODO.md
- [ ] 10. Independent review 2, fact audit, Lighthouse, push, pull request, preview URL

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
- There is no Stripe account or CLI in this environment, so `scripts/fake-stripe.mjs` stands in for Stripe's API locally (test mode only, signs webhooks the same way). Verified: pay at pickup, card with a $2 tip, refund on cancel, bad signature (400), duplicate event, expired checkout releasing stock.
