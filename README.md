# Direct booking site for our Cabo home

A guest site at `/` and an owner admin at `/admin`. Next.js on Cloudflare Workers, with Supabase for the database and owner sign-in.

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

- `app/`, `components/`: the pages. `lib/site.ts` holds the name, photos and demo settings.
- `lib/pricing.ts`: the price a guest sees. It must match `quote()` in `supabase/migrations/0001_booking.sql`.
- `lib/store/`: every data call the pages make, with a demo version and a Supabase version.
- `lib/server/`: code that holds secret keys, behind these addresses:
  - `/api/request` and `/api/checkout`: a guest's request or card payment, after the Turnstile check
  - `/api/stripe-webhook`: Stripe reports a payment
  - `/api/sync`: reads channel calendars
  - `/calendar/<key>.ics`: the link channels read
- `worker.ts`: the site plus the 15-minute calendar schedule.
- `supabase/migrations/`: prices, bookings, channels and who may see what.

## Go live

1. **Supabase.** Create a project, then run `npx supabase link` and `npx supabase db push`. Turn off public sign-ups in Authentication, add your own user, then run in the SQL editor:
   `insert into admins select id from auth.users where email = 'you@example.com';`
2. **Turnstile.** Create a widget for your domain in the Cloudflare dashboard.
3. **Settings.** Copy `.env.example` to `.env.production.local` and fill in only the three `NEXT_PUBLIC_` values; they are built into the page. Set the rest on Cloudflare, one at a time, with `npx wrangler secret put NAME`. Use a long random value for `SYNC_KEY`.
4. **Photos.** Create the bucket with `npx wrangler r2 bucket create cabo-direct-photos`, upload photos, and name them in `lib/site.ts`.
5. **Deploy.** `npm run deploy`, then add your domain to the Worker.
6. Sign in at `/admin`, open Rates, enter real rates, tax and terms, and tick the box saying they are real.

### Card payment

Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. In Stripe, add a webhook to `/api/stripe-webhook` for `checkout.session.completed`. Test with Stripe test keys, then turn on online payment under Rates.

### Channels

Under Channels, paste the channel's iCal link, then paste your link into the channel. Turning a channel off makes that link show the next two years as taken. Calendar links carry dates only: no prices, guest names or messages. Channels refresh them on their own schedule, so a double booking is still possible in the gap; it appears at the top of Bookings.

## Not built yet

- Email alerts for new requests. Until then, check the admin.
- Pushing prices to channels, which needs a channel manager.
