# The Order Window: build plan

Spec: [BUILD-SPEC.md](BUILD-SPEC.md). Branch: `feature/order-window` from `0eaf9e7`. Tick as each phase lands (commit + `npm run check`).

- [x] 1. Spec and plan: BUILD-SPEC.md, AGENTS.md section, branch, plan file, versions printed
- [x] 2. Data layer: Supabase migrations, RLS, stock reservation function, seed, `src/lib/drops.ts` with tests
- [ ] 3. Shop page: pickup tickets, product grid, options sheet, notify block, basket; screenshots; independent review 1
- [ ] 4. Checkout: Stripe Checkout (test mode), webhook, orders, confirmation stamp, `.ics`, cancel and refund, `at_pickup`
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
