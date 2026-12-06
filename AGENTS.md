<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## The Order Window (pre-order shop, owner dashboard)

**Re-read `BUILD-SPEC.md` for the current phase before you start work.** Progress lives in `ORDER-WINDOW-PLAN.md`.

**Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4 (tokens in `src/app/globals.css`), Supabase
(Postgres, Auth, Storage; migrations in `supabase/migrations/`), Stripe Checkout (test mode only), Resend email,
optional Twilio texts, Vercel Cron (`vercel.json`), Zod, Vitest, Playwright.

**Commands**

| Command                 | What it does                                                                             |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| `npm run dev`           | Local site on http://localhost:3000                                                      |
| `npm run check`         | Typecheck, lint, Vitest, format check and the content/safety audit (`scripts/check.mjs`) |
| `npm run db:start`      | Local Supabase stack (Docker) with every migration applied                               |
| `npm run db:reset`      | Re-apply migrations to the local database                                                |
| `npm run seed:ovenbell` | Load her menu, both drops and the weekly Wednesday template                              |
| `npm run e2e`           | Playwright end-to-end suite (needs `db:start` and a built app)                           |

**Rules that never bend**

- Do not redesign or remove anything that already works on her site. This build adds a system; it does not change her look.
- Real facts only. Every price, item, description, time and allergen comes from BUILD-SPEC.md section 3 or from her later. Unknowns are `[CONFIRM: …]` and are never shown as fact. No invented reviews, stock counts, or "selling fast" messages.
- Never show a photo she marked as not hers. Never use stock photos.
- Test mode only for payments. No live keys, no real charges, no Stripe account creation.
- Customer data stays private: RLS on every table, service role on the server only, no customer data in URLs or logs.
- Texts only to people who ticked consent, with the consent wording stored.
- No em dashes or double hyphens in copy.
- Never name the old ordering platform on the customer-facing site.
- Never push to `main` or the production branch. Pull request and preview only.
