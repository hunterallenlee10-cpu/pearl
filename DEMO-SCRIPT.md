# Demo script: The Order Window (5 minutes, on her own phone)

For Hunter. The goal is one moment: she orders on her phone in under a minute, then opens her dashboard
and sees the order land on her bake list.

## Before you sit down (10 minutes, the day before)

- The preview (or production) has a Supabase project, **Stripe test keys** and Resend set in Vercel
  (see SWITCH-FROM-OVENBELL.md, "Before the switch"). Settings in the dashboard should say "Stripe test mode: no
  real money moves."
- Her email (`pearlbakerymd@gmail.com`) is in `ADMIN_EMAILS`, and the Wednesday drop is open (Drops → the next
  Wednesday → "Open now").
- If the preview needs a Vercel login, make a share link from the Vercel toolbar ("Share") so her phone can open
  it without one.
- Have the link ready to text her: `https://<preview address>/order`.

## The walkthrough

1. **Order like a customer (about a minute).** Text her the `/order` link and ask her to open it.
   - It lands on her pre-order page, in her colours, with the Wednesday pickup ticket: order by, pick up, the
     farmstand, and "Closes tomorrow" style countdown.
   - Tap **Choose options · $11** on the Organic sourdough sandwich bread, tick **Cinnamon swirl +$1**,
     **Add to basket · $12.00**, then **View basket**.
   - **Continue**, her name and email, **Continue to payment**, pick a tip or "No tip", **Pay … securely**.
   - Stripe's page in test mode: card `4242 4242 4242 4242`, any future date, any 3 digits, any ZIP. Pay.
   - She lands on her own confirmation: the pickup ticket gets its "Confirmed" stamp, the order number, "Add to
     calendar", directions, and "Cancel or change" until the cut-off.
2. **The email (20 seconds).** Her inbox: the order confirmation with the calendar file, and the "new order"
   alert that comes to her as the baker.
3. **Her dashboard (about two minutes).** Open `/admin` on the same phone. She types her email and gets a
   6-digit code (or taps the link in the same email).
   - **Today**: the next pickup, how many orders, her test order in the pickup list with "Picked up" ready
     for Wednesday at the stand.
   - **Bake list**: "Organic sourdough sandwich bread: 1 (cinnamon swirl: 1)". Show "Print bake list" (fits one
     page) and the packing view by customer.
   - Show the bottom tabs: Today, Drops, Orders, Menu, People. Add it to her home screen like an app
     (Share → Add to Home Screen).
4. **Opening a drop (about a minute).** Drops → the following Wednesday (created as "scheduled") → **Open now**. The
   prompt appears: "Tell your {count} subscribers?" with a message she can edit, sent by email (and text to
   people who said yes to texts). Leave it unsent in the demo; "Not this time" dismisses it. Do this step on
   the preview only: on the live site "Open now" really opens the drop to customers.
5. **Clean up.** Orders → her test order → **Cancel and refund** → Yes. In test mode nothing real moves; the
   refund shows on the order.

## What she has now, and what this gives her

|                                                       | Now (Ovenbell)                               | Her own site                                                                                     |
| ----------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Where customers buy                                   | A separate page with someone else's branding | Her own site, her look, one place                                                                |
| Monthly cost                                          | `[CONFIRM: her current monthly fee]`         | No platform fee; Stripe's card fee per order (her own Stripe account), hosting `[CONFIRM: plan]` |
| Weekly and holiday drops                              | Yes                                          | Yes, several open at once, Wednesday created automatically                                       |
| Options, tips, basket per pickup, three-step checkout | Yes                                          | Yes, plus pay at pickup when she wants it                                                        |
| Customer emails                                       | Confirmation, reminder, preferences, updates | The same, from her own address, plus texts for people who opt in                                 |
| Her customer list                                     | In Ovenbell's database                       | Hers: export it any time (People → Export)                                                       |
| Prep list                                             | Daily prep list                              | Bake list per pickup with option totals, printable, plus a packing list by customer              |
| Custom cake quotes                                    | Quotes with deposits                         | Cake builder requests land in Quotes; reply with a price and a Stripe deposit link               |
| Pickup day                                            | Order list                                   | Today screen: tap "Picked up", search by name, "running late" message to everyone                |
