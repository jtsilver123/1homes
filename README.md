# Direct booking site for our Cabo home

A guest site at `/` and an owner admin at `/admin`. Next.js on Cloudflare Workers (through vinext), with Supabase for the database and owner sign-in.

With no Supabase address set, the site runs as a **demo** and saves only in the visitor's browser. Do not share it with guests in that state: their requests would not reach you.

## Run it

```bash
npm install
```
```bash
npm run dev
```

`npm test` runs the booking rules against an in-memory Postgres. `npm run typecheck` checks the types. `npm run preview` runs the site in Cloudflare's own runtime.

## Where things are

- `app/`, `components/`: the pages. `lib/site.ts` holds the starting details and demo settings; owners change the name, photos, beds and amenities under Home in the admin.
- `lib/pricing.ts`: the price a guest sees. It must match `quote()` in `supabase/migrations/0001_booking.sql`.
- `lib/store/`: every data call the pages make, with a demo version and a Supabase version.
- `lib/server/`: code that holds secret keys, behind these addresses:
  - `/api/request` and `/api/checkout`: a guest's request or card payment, after the Turnstile check
  - `/api/stripe-webhook`: Stripe reports a payment
  - `/api/sync`: reads channel calendars
  - `/api/notify`: emails a guest whose stay was approved
  - `/api/assist`: AI help for owners
  - `/api/photos`: photo uploads from the admin
  - `/calendar/<key>.ics`: the link channels read
- `worker.ts`: the site plus the 15-minute calendar schedule.
- `lib/checklist.ts`: which jobs are due for each stay
- `supabase/migrations/`: prices, bookings, channels, checklist and who may see what.

## Go live

1. **Supabase.** Create a project, then run `npx supabase link` and `npx supabase db push`. Turn off public sign-ups in Authentication, add your own user, then run in the SQL editor:
   `insert into admins select id from auth.users where email = 'you@example.com';`
2. **Turnstile.** Create a widget for your domain in the Cloudflare dashboard.
3. **Settings.** Copy `.env.example` to `.env.production.local` and fill it in with real values. Use a long random value for `SYNC_KEY`. Leave the Stripe lines empty for now.
4. **Photos.** Create an R2 bucket named `cabo-direct-photos` in the dashboard. After you deploy, add photos under Home in the admin.
5. **Deploy.** Sign in with `npx cf auth login`, then run `npm run deploy`. Add your domain to the Worker. The calendar sync then runs every 15 minutes.
6. Sign in at `/admin`, open Rates, enter real rates, tax and terms, and tick the box saying they are real.

### Card payment

Fill in `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, turn on their two lines in `cloudflare.config.ts`, and deploy. In Stripe, add a webhook to `/api/stripe-webhook` for `checkout.session.completed`. Test with Stripe test keys, then turn on online payment under Rates.

### Email alerts

In Cloudflare, set up your domain under Email Service. Fill in `EMAIL_FROM`, turn on its line in `cloudflare.config.ts`, deploy, and add a contact email under Rates. Owners hear about new requests, payments, double bookings and calendars that stop syncing, at the address they sign in with. Guests get a receipt and an approval email. Emailing guests needs the paid Workers plan; the free plan only reaches addresses you have verified.

### AI help

Fill in `ANTHROPIC_API_KEY`, turn on its line in `cloudflare.config.ts`, and deploy. It answers questions under Assistant and drafts guest replies inside a stay. It cannot change or send anything. Stays, guest names and guest messages are sent to Anthropic, which keeps them for 30 days with this model; emails and phone numbers are left out.

### Channels

Each channel card in the admin has its steps. In short: paste the channel's iCal link, then paste your link into the channel. Turning a channel off makes that link show the next two years as taken. Calendar links carry dates only: no prices, guest names or messages. Channels refresh them on their own schedule, so a double booking is still possible in the gap; it appears at the top of Bookings.

## Not built yet

- Pushing prices or listings to channels, which needs a channel manager.
