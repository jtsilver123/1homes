# Direct booking site for the Cabo home

A guest site and an owner admin (`/#admin`) in plain HTML and JavaScript, with Supabase behind them. No build step.

- `public/` is the whole website. `config.js` holds the name, Supabase keys, photos and logos.
- `supabase/migrations/` holds the database: prices, bookings, channels and who may see what.
- `supabase/functions/`: `checkout` and `stripe-webhook` (card payment), `sync` (read channel calendars), `calendar` (the link channels read).
- `npm install && npm test` runs the booking rules against an in-memory Postgres.

With no Supabase keys in `config.js` the site runs as a demo and saves only in the visitor's browser. Do not share it with guests in that state: their requests would not reach you.

## Go live

1. Create a Supabase project. Run `supabase link`, then `supabase db push`, then `supabase functions deploy`.
2. In Supabase Authentication, turn off public sign-ups and add your own user. Then run in the SQL editor:
   `insert into admins select id from auth.users where email = 'you@example.com';`
3. Put the project URL and publishable key in `public/config.js`.
4. Host `public/` anywhere static (Vercel, Cloudflare Pages, Netlify). Set `public` as the output folder with no build command.
5. Sign in at `/#admin`, open Rates, enter real rates, tax and terms, and tick the box saying they are real.
6. Schedule the sync. Set a long random `SYNC_KEY` with `supabase secrets set`, then use a Supabase cron job to POST to `/functions/v1/sync` every 15 minutes with the header `x-sync-key`.

### Card payment

Set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `SITE_URL` as Supabase secrets. In Stripe, add a webhook to `/functions/v1/stripe-webhook` for `checkout.session.completed`. Test with Stripe test keys, then turn on online payment under Rates.

### Channels

Under Channels, paste the channel's iCal link, then paste your link into the channel. Turning a channel off makes that link show the next two years as taken. Calendar links carry dates only: no prices, guest names or messages. Channels refresh them on their own schedule, so a double booking is still possible in the gap; it appears at the top of Bookings.

## Not built yet

- Email alerts for new requests. Until then, check the admin.
- Pushing prices to channels, which needs a channel manager.
