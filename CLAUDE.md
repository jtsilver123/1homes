# Direct booking for our Cabo home

Guests explore the home and book direct. Owners get one admin that brings Airbnb, Vrbo and other channels together, with AI helping to run it.
Feel: calm, natural and clean, with natural materials, large imagery and uppercase sans headings. Delightful to use. It may share the mood of nature-led hotels such as 1 Hotels, but it is its own brand: never copy their name, logo, photos, wording or layouts.

This repo is public. Keep addresses, guest details, keys, real calendar links and owner contact details out of it.

## Stack

- React and Next.js (App Router, TypeScript)
- Supabase: Postgres, owner sign-in, access rules
- Cloudflare: Workers through vinext (Cloudflare's recommended way to run Next.js; settings in `cloudflare.config.ts`), R2 for photos, Cron Triggers for calendar sync, Turnstile on the request form, DNS

## Decisions to keep

- The database sets prices and blocks overlaps. `quote()` exists in both `supabase/migrations/0001_booking.sql` and `lib/pricing.ts`; change them together. `test/db.test.js` compares the two and must keep passing.
- Guests request dates and an owner approves. Instant card payment is a switch under Rates.
- A sold stay on any channel blocks those dates everywhere. Channel calendars import sold stays only; owners block dates in the admin, not on a channel.
- Turning a channel off makes our calendar link show two years as taken. It does not remove the listing.
- Each stay shows its source, the platform fee and what we keep. The fee % is saved on the booking.
- The Supabase service role key and Stripe keys stay on the server. Keep the Stripe signature check.
- Read public values as `process.env.NEXT_PUBLIC_X`, written out in full. They are filled in at build time, so a lookup by name is empty once deployed.
- `request_stay` is only callable by our server, so nobody can skip the Turnstile check.
- Use only accounts the owners connect for this project, never a work account.
- Never use another company's name as ours, or its photos or logos without permission.

## Still open

- Placeholders: the name "Casa Arco", rates, channel fees, minimum stay, cancellation terms, tax, photos.
- Confirm with the owners: bed layout, plunge pool, and whether direct guests can use the pools, spa, gym and beach access.
- Not tested: real Supabase, owner sign-in, real Stripe, live Airbnb and Vrbo calendars.
- Not built: email alerts, pushing prices to channels, AI help in the admin.

## Order of work

1. Save these notes. 2. Rebuild in Next.js. 3. Connect Supabase and test owner sign-in. 4. Email alerts for new requests and approvals. 5. Schedule the calendar sync and test one real channel. 6. Replace the placeholders. 7. Stripe in test mode.
