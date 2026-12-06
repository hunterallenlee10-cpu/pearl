# Switching Pearl Bakery from Ovenbell to her own site

For Hunter, to walk her through. Plain steps, in order. Nothing here moves money until step 3, and only she
creates the Stripe account.

## Before the switch: setup (Hunter, about an hour)

Do these once, in any order, before the week of the switch. Each service is optional to the site: the shop
works without it and turns the feature on when its keys are added in Vercel.

1. **Database (Supabase).** Create a project for her (ideally under her own Supabase account, so her customer
   list is hers: `[CONFIRM: whose Supabase account holds her data]`). Then, from this repo:
   ```bash
   npx supabase link --project-ref <her-project-ref>
   ```
   ```bash
   npm run db:push
   ```
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=<url> SUPABASE_SERVICE_ROLE_KEY=<service key> npm run seed:ovenbell
   ```
   In Vercel add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and a
   random `CRON_SECRET`. Supabase's free plan pauses a project after a week with no activity; the daily jobs keep
   it awake, but check her plan if the site is ever quiet for longer.
2. **Dashboard sign-in email.** In Supabase → Authentication:
   - URL Configuration: Site URL = her domain; add `https://<her domain>/admin/auth/confirm` (and
     `https://*-leu2.vercel.app/admin/auth/confirm` for previews) to Redirect URLs.
   - Email Templates: paste `supabase/templates/magic_link.html` into **Magic Link** and **Confirm signup**,
     subject "Your Pearl Bakery sign-in code".
   - SMTP Settings: turn on custom SMTP with Resend (host `smtp.resend.com`, port 465, user `resend`, password
     a Resend API key, sender on her verified domain). Supabase's built-in sender only mails members of the
     Supabase organisation, so without this her sign-in code never arrives.
   - `ADMIN_EMAILS` in Vercel lists who can sign in: `pearlbakerymd@gmail.com`, plus Hunter's own address for
     support.
3. **Email (Resend).** Add and verify her domain in Resend, then set `RESEND_API_KEY` and
   `RESEND_FROM` (e.g. `Pearl Bakery <orders@her domain>`).
4. **Texts (Twilio, optional).** A US number needs A2P 10DLC registration before carriers deliver texts:
   `[CONFIRM: 10DLC registration for her (sole proprietor brand and campaign), approval time and fees]`. Once
   approved, set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`, and in Twilio set the number's
   "A message comes in" webhook to `https://<her domain>/api/twilio/inbound` (POST). STOP, START and HELP are
   handled there.
5. **Hosting plan.** Vercel's Hobby plan is for personal, non-commercial sites, and a shop taking orders is
   commercial: `[CONFIRM: move the project to a Pro plan before launch]`. The scheduled jobs already fit Hobby
   (once a day each).
6. **Preview sharing.** Previews on this team need a Vercel login. To show her a preview, use "Share" in the
   Vercel toolbar on the preview (a link that works without logging in) or turn off Deployment Protection for
   previews in the project settings.

## The switch

1. **Do not move the Christmas Eve drop.** Those orders are already open on Ovenbell and close Sunday, Dec 20.
   Fulfil it where it is. The Christmas Eve drop on the new site stays a draft (the seed makes it one).
2. **The week of the switch**, she opens `/admin` on her phone and:
   - goes through **Menu**: every seeded item shows "Please check this item." until she ticks "I've checked the
     name, price and description"; she fixes descriptions, uploads any missing photos, and confirms allergens
     (chips, then "These are right: show them to customers"; until then customers are told to ask her). Items
     with "This is an example photo" ticked keep a small "Example photo" tag until she swaps the photo.
   - opens the next Wednesday drop in **Drops** (the site creates the next two Wednesdays as "scheduled") and
     sets how it takes payment (online, at pickup, or both: `[CONFIRM: online payment, pay at pickup, or both]`),
     whether tips are on (`[CONFIRM: does she want tips on]`), and any per-item limits (`[CONFIRM: per-item
quantity limits]`). The tip buttons themselves are in **Settings**.
   - The defaults every new Wednesday drop starts from (items, times, payment, tips) are the Wednesday template,
     seeded from `src/content/shop-menu.ts`. To change them for good, Hunter edits the `drop_templates` row in
     Supabase's table editor (e.g. when orders open: `[CONFIRM: when each week's Wednesday pre-order opens]`).
3. **Her Stripe account.** She creates it herself (her name, her bank; LEU never holds her money). Hunter adds the
   live keys in Vercel: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `STRIPE_LIVE_APPROVED=yes` (a live key
   is ignored without that last one). In Stripe → Developers → Webhooks add
   `https://<her domain>/api/stripe/webhook` with the events `checkout.session.completed`,
   `checkout.session.expired`, `checkout.session.async_payment_succeeded` and
   `checkout.session.async_payment_failed`. Then place a $1 test order on the live site (a drop with a $1 test
   item, or a $1 tip on a real item she then cancels) and cancel it from the dashboard: the refund goes back
   automatically. Check the order, the emails and the refund all show up. `Settings` in the dashboard shows
   whether Stripe is in test or live mode.
4. **Her customers.** She exports her subscribers and customers from Ovenbell if it allows it, and imports the
   CSV in **People → Import**: map the columns, preview, import. Email consent comes across only where the file
   says they agreed; text consent is never imported (people opt in again on the site). If Ovenbell has no export,
   she posts one message: "Orders are now live on my website, tap to get notified" with the `/order` link.
5. **First drop on the new site:** the first Wednesday drop after Christmas, so she runs one full cycle (open,
   tell subscribers, bake list, pickups) before the next holiday. In **Drops**, open it and send "Tell your
   subscribers".
6. **Update every link** to `https://<her domain>/order`: the Facebook page button, the Instagram bio, the Google
   Business Profile order link, and any printed QR code at the stand. Run `npm run qr` once the domain is set
   (it writes `public/order-qr.svg`, served at `/order-qr.svg`) and print that, never the current one, which
   points at the temporary Vercel address.
7. **Keep the old shop for two weeks** with a pinned note pointing to the new link, then cancel the Ovenbell
   subscription.
8. **Domain.** The site needs her real domain before launch (`NEXT_PUBLIC_SITE_URL` in Vercel, `[CONFIRM:
domain]`), so emails and links carry her name and search engines may index the site. `RESEND_FROM` needs
   that domain verified in Resend (setup step 3).

## If something goes wrong

- **No sign-in email:** check Supabase → Authentication → Logs, and that custom SMTP is on (setup step 2).
- **Card payments missing:** Settings in the dashboard shows Stripe's state; check the webhook in Stripe shows
  successful deliveries. Orders that were paid but missed the webhook are picked up when the customer lands on
  the thanks page.
- **Emails not arriving:** without `RESEND_API_KEY` every email is recorded as skipped (orders are still saved
  and appear in the dashboard). The order page in the dashboard lists every email and text sent.
- **Database down:** the shop falls back to the Wednesday menu in `src/content/shop-menu.ts` and orders arrive
  by email as requests, the way pre-orders worked before.
