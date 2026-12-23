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
- Booking.com labels real bookings "CLOSED - Not available", so everything in its calendar counts as sold.
- Every confirmed stay gets the same checklist, whichever channel it came from. Due days follow the stay's dates. The jobs live in their own table, not in settings, because guests can read settings.
- AI help reads the records and never changes or sends anything. Guest emails, phone numbers and calendar links are not sent to it.
- A failed email must never fail the booking it reports.
- Read public values as `process.env.NEXT_PUBLIC_X`, written out in full. They are filled in at build time, so a lookup by name is empty once deployed.
- `request_stay` is only callable by our server, so nobody can skip the Turnstile check.
- Use only accounts the owners connect for this project, never a work account.
- Never use another company's name as ours, or its photos or logos without permission.

## Still open

- Placeholders: the name "Casa Arco", rates, channel fees, minimum stay, cancellation terms, tax. Owners set the name, photos, beds and amenities under Home in the admin.
- Confirmed by the owner: 3 bedrooms, 4 beds, 3.5 bathrooms. They own the home and say they are allowed to use its photos from the 1 Homes listing. `public/home/` holds the 11 they picked: two king rooms, a room with two beds, a plunge pool. The listing also shows a second home with turquoise cushions and a firepit; it is not this one, so do not use it. Still to confirm: whether direct guests can use the pools, spa, gym and beach access.
- Not tested: real Supabase, owner sign-in, real Stripe, live Airbnb, Vrbo and Booking.com calendars, real emails, AI help with a real key.
- Not built: pushing prices or listings to channels, which needs a channel manager.

## Next: more owners (planned, not built)

- We run it as a managed service: owners list here and on the big platforms, we guide the account setup, and every stay lands in one admin with its checklist. Connecting platforms automatically (prices, messages, listings) needs a channel manager with an API, such as Channex; not chosen yet.
- Three roles: superadmins see everything; an owner runs only their own home; guests browse all homes.
- Every setting, booking, channel, photo and calendar link needs a home id, with access rules in the database. Today the code assumes one home.
- Guests pay by card on the site. Stripe Connect pays each owner after our fee, and owners link their bank through Stripe's own bank sign-in. Each payout shows what the guest paid, our fee and what reached the bank.
- The fee is a setting, and the rate is saved on each booking. It is not decided yet.
- Stripe's self-serve cross-border payouts do not list Mexico, and its bank sign-in is for US banks. Owners paid in Mexico need another route; ask Stripe before building it.
- Ask a Mexican tax adviser whether we must withhold tax on owners' payouts.

## Order of work

1. Save these notes. 2. Rebuild in Next.js. 3. Connect Supabase and test owner sign-in. 4. Email alerts for new requests and approvals. 5. Schedule the calendar sync and test one real channel. 6. Replace the placeholders. 7. Stripe in test mode.
