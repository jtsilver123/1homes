# Direct booking for homes in Cabo

While one home is live, `/` is that home. Once two are, guests browse them at `/` and book each at `/homes/<name>`. Owners run theirs at `/admin`, where Superadmins see every home. A cleaner or local manager an owner adds sees only their jobs and dates at `/jobs`. Next.js on Cloudflare Workers (through vinext), with Supabase for the database and owner sign-in.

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

- `app/`, `components/`: the pages. `lib/site.ts` holds the site's name, the first home's starting details and the demo settings; owners change their home's details under Home in the admin.
- `lib/phase.ts`: the switch between phase 1 (your own home alone) and phase 2 (other owners can join)
- `lib/pricing.ts`: the price a guest sees. It must match `quote()` in `supabase/migrations/0012_direct.sql`.
- `lib/properties.ts`: each property's name, page, amenities, wording, shape and colours, all in one entry. To add a property, add an entry; the switch, its pages, the owner side and the forms follow
- `lib/advice.ts`: rate suggestions, matching rates on other sites, open weeks and who to thank
- `components/guest/pages.ts`: the pages each home has
- `lib/money.ts`: the platform's fee, our fee and what the owner keeps
- `lib/store/`: every data call the pages make, with a demo version and a Supabase version.
- `lib/server/`: code that holds secret keys, behind these addresses:
  - `/api/request` and `/api/checkout`: a guest's request or card payment, after the Turnstile check
  - `/api/pay`: card payment for a stay the owners approved
  - `/api/apply`: an owner asking to join, after the Turnstile check
  - `/api/join`: an owner's application, their documents (`/proof`) and our answer (`/decide`)
  - `/api/stripe-webhook`: Stripe reports a payment
  - `/api/sync`: reads channel calendars
  - `/api/notify`: emails a guest whose stay was approved or declined
  - `/api/write`: emails a guest a reply the owner has read and approved
  - `/api/assist`: AI help for owners
  - `/api/draft`: writes a home's page from the owner's own words, for them to check and save
  - `/api/tidy`: once a day, deletes photos no home or profile has used for a week
  - `/api/mcp`: the connector for an owner's own AI assistant
  - `/api/photos`: photo uploads from the admin
  - `/api/invite`: adds an owner, or a cleaner or local manager, and emails them (Superadmins, or the main owner)
  - `/api/bank`: opens Stripe's bank forms inside the admin
  - `/api/payout`: sends an owner their share of a stay (Superadmins only)
  - `/calendar/<key>.ics`: the link channels read
  - `/schedule/<key>.ics`: one owner's private link to their home's schedule
- `worker.ts`: the site plus the 15-minute calendar schedule.
- `lib/checklist.ts`: which jobs are due for each stay
- `supabase/migrations/`: homes, owners, prices, bookings, channels, checklist, payouts and who may see what. `testing/db.js` runs them for the tests.
- `docs/community.md`: the plan for the owners' community
- `docs/money-and-tax.md`: how money moves, what we read about Mexican tax, guests we find, and questions for the adviser and lawyer

## Phase 1 and phase 2

The site starts in phase 1: your home alone, with everything for other owners hidden. When you are ready to invite them, set `NEXT_PUBLIC_OPEN_TO_OWNERS=yes` in `.env.production.local` and deploy again. That opens `/owners`, `/join`, the community and the Superadmin pages. Take it out and deploy again to go back.

Before phase 2, connect Stripe for paying owners, and have the lawyer and tax adviser answer `docs/money-and-tax.md`. In phase 1, card payments go straight to your own Stripe account, so skip Paying owners below.

## Go live

Work down the list in this order: a domain on Cloudflare, Supabase, Turnstile, settings, photos, deploy, Email, first sign-in, then Card payment and Paying owners below, and AI help last. Guests can ask for dates after step 7; the rest can follow.

1. **Supabase.** Create a project, then run `npx supabase login`, `npx supabase link` and `npx supabase db push`. Under Authentication, set the Site URL to your site, add its `/admin`, `/join` and `/jobs` addresses to the redirect URLs, keep email sign-in on, and turn on Google (it needs a client ID and secret from Google Cloud). Leave sign-ups on: a new owner's first sign-in creates their account, and an account that is not on a home sees nothing. Its built-in email is only meant for testing; see Email below.
2. **Turnstile.** Create a widget for your domain in the Cloudflare dashboard.
3. **Settings.** Copy `.env.example` to `.env.production.local` and fill it in with real values. Use a long random value for `SYNC_KEY`. Leave the Stripe lines empty for now.
4. **Photos.** Create an R2 bucket named `cabo-direct-photos` in the dashboard. Create a second one named `cabo-direct-proofs` for owners' documents and photos of homes sent to their owners, and never give that one a public address. After you deploy, add photos under Home in the admin, for each home.
5. **Deploy.** Sign in with `npx cf auth login`, then run `npm run deploy`. Add your domain to the Worker. The calendar sync then runs every 15 minutes.
6. **Email and first sign-in.** Set up Email below now, or nobody hears about requests. Then sign in at `/admin` and make yourself a Superadmin in Supabase's SQL editor:
   `insert into admins select id from auth.users where email = 'you@example.com';`

   Then open Home, Who can sign in, and add your own email first, so you are the home's main owner. Only the main owner can say how guests pay.
7. **Rates.** Refresh `/admin`, open the home, then Money, then Rates. Enter real rates, tax, terms and a contact email, and switch on “My prices are right. Let guests book”. Until then the database refuses requests.

### Card payment

In Stripe, add a webhook to `/api/stripe-webhook` for `checkout.session.completed` and copy its signing secret. Fill in `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, turn on their two lines in `cloudflare.config.ts`, and deploy. Test with Stripe test keys, then choose under Rates: guests pay on their stay page once approved, or straight away without approval.

Only guests who find the home on the site pay by card. Guests an owner sends pay that owner directly, in the way the main owner writes under Money, Payments. The owner marks those stays as paid.

A damage deposit keeps the guest's card with Stripe while they pay; nothing is held or charged. The owner asks for an amount on the stay, a Superadmin charges it or says no there, and the card is removed two weeks after the stay. After a charge, send the owner their money in Stripe yourself. Guests must have agreed to this in the rental agreement, so have a lawyer check that part.

### More homes and owners

In the admin, choose All homes, then Add a home. It starts as a draft that guests cannot see, with its own rates, channels, checklist and calendar links. Under Home, choose its property (1 Homes or Hacienda) and add its owners under People; the first is the main owner. Make it live under Setup when it is ready. Guests see the toggle between the two properties once each has a live home. Owners sign in with Google or an emailed link, using that address. Only a Superadmin can change a home's web address, status, fees or online payment.

### Owners who apply

Owners join at `/join`: they sign in, say who they are and which home is theirs, and add a document that shows it. Superadmins get an email and answer under Owners who applied, in All homes (or under Home, Setup while there is one home). Open the document, then approve, ask for something more, or decline. Approving adds a private draft home with them as its main owner, which opens the admin and the community to them; guests see nothing until you make the home live. Documents are deleted when you decide, with the 15-minute schedule trying again if one could not be.

### Paying owners

Turn on Connect in Stripe and accept its platform terms. Set `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, then build and deploy again. Owners with a US or Canadian bank connect it under Payments without leaving the admin; Stripe keeps their bank and identity details, and may open a small window to confirm who they are. Once a guest has arrived, a Superadmin presses Pay owner: the card payment, less Stripe's charge and our fee, goes to the owner's Stripe balance and then their bank. Payouts cover stays paid for by card here. Airbnb and the others pay owners themselves, so our fee on those stays is worked out but not collected.

Refund a guest before paying the owner. When a paid stay is cancelled, refund it in Stripe, then press I have refunded them under Payments; the reminder stays until you do. After a payout, get the money back in Stripe by reversing the transfer. When a home gets a new main owner, its bank connection is cleared and they connect their own.

### Email

Guests and owners both get email, sent through Resend.

1. Make a Resend account just for this, add your domain there and copy the DNS records it gives you into Cloudflare. Wait until Resend says the domain is verified.
2. Create an API key. Fill in `RESEND_API_KEY` and `EMAIL_FROM` (such as `Homes in Cabo <hello@your-domain>`), turn on their lines in `cloudflare.config.ts`, and deploy.
3. In each home, add a contact email under Rates. Guests' replies go there, and guests are not emailed without it.
4. Sign-in links: in Supabase, open Authentication, Email, SMTP Settings and enter host `smtp.resend.com`, port `465`, username `resend`, the API key as the password, and the same sender.

Guests hear when a request arrives and when it is approved or declined. Owners hear about new requests, payments, double bookings and calendars that stop syncing, at the address they sign in with. People who apply hear our decision. A failed email never stops a booking; the admin says so, so you can write yourself. Resend's free plan allows 3,000 emails a month and 100 a day.

### Invite credit

Under All homes, set what an owner earns for bringing in another. Empty means off. It is earned when the new home's first stay is paid out, and covers our fee on their next payouts until it is used up.

### AI help

Fill in `ANTHROPIC_API_KEY`, turn on its line in `cloudflare.config.ts`, and deploy. It answers questions under Ask, drafts guest replies inside a stay, and writes a home's page from a listing the owner pastes. It can suggest answering a request, closing nights or ticking a job; the owner's tap makes the change. Stays, guest names and guest messages are sent to Anthropic, which keeps them for 30 days with this model; emails and phone numbers are left out.

### Channels

Each channel card in the admin has its steps. In short: paste the channel's iCal link, then paste your link into the channel. Turning a channel off makes that link show the next two years as taken. Calendar links carry dates only: no prices, guest names or messages. Channels refresh them on their own schedule, so a double booking is still possible in the gap; it appears at the top of Bookings.

### Direct connection (paid, optional)

Calendar links are free. A direct connection through Beds24 also sends prices, minimum stays and taken dates to Airbnb, Vrbo and Booking.com, and brings back each stay with the guest's name, amount and fee, every 15 minutes. In December 2026 Beds24 listed €14.90 a month, plus €3 for each home and €0.65 for each site it is connected to: about €20 for one home on three sites, about €64 for ten. Not tested with a real account.

1. Before paying, ask Beds24 support in writing: may we use one account for homes with different owners, does its Vrbo connection work for homes in Mexico, and can each owner's Vrbo be in the same account?
2. Open an account in our own name. Add the home as a property with one room, in US dollars.
3. Under Marketplace, API, make an invite code that can read and write bookings and inventory, and read personal and financial booking details. Trade it for a refresh token within a day: `curl -H "code: <code>" https://api.beds24.com/v2/authentication/setup`. Put the `refreshToken` in `BEDS24_TOKEN`, turn on its line in `cloudflare.config.ts`, and deploy.
4. In the admin, open the home, then Home, Setup, Direct connection, and follow its steps.
5. Check one night of each kind on the real listing: free, taken here, and a season price.

### Get found

Do this last, once the site is on its own domain with real prices.

1. Add the domain in [Google Search Console](https://search.google.com/search-console) and submit `https://your-domain/sitemap.xml`. Check there that the site is included in Google's AI search features.
2. Import it from there into [Bing Webmaster Tools](https://www.bing.com/webmasters). Other search tools use Bing's results too.
3. In Cloudflare, under Security, Settings, "AI Crawler and Agent access policies", keep Search and Agents on Allow.
4. Ask for the front page and two guides to be indexed. New sites can take weeks to appear, and nobody can promise a position.
5. Links from real places help most: the owners' own pages, travel advisors, local businesses.

## Not built yet

- Messages from Airbnb, Vrbo and Booking.com guests in the admin, and creating listings there.

### Owners' own assistants

Owners can connect an assistant they already use, such as Claude, ChatGPT or Muse. It needs no key of ours.

1. In Supabase, under Authentication, open OAuth Server and turn it on. Set the authorization path to `/connect`, and allow dynamic client registration.
2. Check that the Site URL is your site, and add `/connect**` on your site to the redirect URLs.
3. In your assistant, add a custom connector with the address `https://<your site>/api/mcp`. It opens `/connect`, where you sign in and choose what it may do.
4. Test it on one home before telling owners: ask who is coming next, then ask it to close a night and check that it waits for your yes.

`npx supabase db push` also sets the check that keeps an assistant's sign-in away from everything else. To see that it is on, call any table with an assistant's token: the answer must be "An assistant cannot open this." Check too that changing the account itself (`PUT /auth/v1/user`) with that token is refused, with a 403. Do both again after restoring the database from a backup.
