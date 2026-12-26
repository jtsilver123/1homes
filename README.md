# Direct booking for homes in Cabo

While one home is live, `/` is that home. Once two are, guests browse them at `/` and book each at `/homes/<name>`. Owners run theirs at `/admin`, where Superadmins see every home. A cleaner or local manager an owner adds sees only their jobs and dates at `/jobs`. Next.js on Cloudflare Workers (through vinext), with Supabase for the database and owner sign-in.

## Where it stands (December 26, 2026)

- **Live:** the site at `https://caboprivatestays.com`, in phase 1A. The database, spam check, photo storage, emails, emailed sign-in links and the 15-minute schedule are set up, and booking is open. Guests see no prices: they ask for dates, and the owners send the price with their yes.
- **On, but nobody has used it yet:** sign-in with Google, and the connector for an owner's own assistant.
- **Off:** card payment, AI help, booking site calendars, the paid direct connection, and phase 2.
- **Still to do:** one real stay from request to "It has arrived", and the answers from the building, a tax adviser and a lawyer. The steps below stay here for changing something or setting the site up again.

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

- `app/`, `components/`: the pages. `lib/site.ts` holds the site's name, the first home's starting details and the demo settings; owners change their home's details under Set up in the admin.
- `lib/phase.ts`: the switch between phase 1 (your own home alone) and phase 2 (other owners can join)
- `phase2/`: everything only phase 2 uses, with its own steps in `phase2/README.md`
- `lib/pricing.ts`: the price a guest sees. It must match `quote()` in `supabase/migrations/0038_on_time.sql`.
- `lib/properties.ts`: each property's name, page, amenities, wording, shape and colours, all in one entry. To add a property, add an entry; the switch, its pages, the owner side and the forms follow
- `lib/advice.ts`: rate suggestions, the building's official rate beside yours, matching rates on other sites, open weeks and who to thank
- `components/guest/pages.ts`: the pages each home has
- `lib/money.ts`: the platform's fee, our fee and what the owner keeps
- `lib/store/`: every data call the pages make, with a demo version and a Supabase version.
- `lib/talk.ts`: the conversation between a guest and the owners
- `lib/messages.ts` and `lib/server/letterhead.ts`: the words of the emails, and the one design they all wear
- `lib/server/`: code that holds secret keys, behind these addresses:
  - `/api/request` and `/api/checkout`: a guest's request or card payment, after the Turnstile check
  - `/api/pay`: card payment for a stay the owners approved
  - `/api/stripe-webhook`: Stripe reports a payment
  - `/api/sync`: reads channel calendars
  - `/api/notify`: emails a guest whose stay was approved or declined
  - `/api/write`: an owner's message to a guest, shown on the stay page and emailed
  - `/api/assist`: AI help for owners
  - `/api/draft`: writes a home's page from the owner's own words, for them to check and save
  - `/api/tidy`: once a day, deletes photos no home or profile has used for a week
  - `/api/daily`: once a day, sends the guest emails you turned on and forgets old cards
  - `/api/official`: once a week for each home, and on Look now, reads what the building asks for a home of the same size
  - `/api/message` and `/api/review`: a guest's message to the owners, shown in the admin and emailed, or their review
  - `/api/check`: photos of the home from an owner or the cleaner
  - `/api/card` and `/api/deposit`: keeping a card for damage, and charging it
  - `/api/mcp`: the connector for an owner's own AI assistant
  - `/api/photos`: photo uploads from the admin
  - `/api/invite`: adds an owner, or a cleaner or local manager, and emails them (Superadmins, or the main owner)
  - `/calendar/<key>.ics`: the link channels read
  - `/schedule/<key>.ics`: one owner's private link to their home's schedule
- `worker.ts`: the site, the 15-minute calendar schedule and the two daily jobs.
- `lib/checklist.ts`: which jobs are due for each stay
- `supabase/migrations/`: homes, owners, prices, bookings, channels, checklist, payouts and who may see what. `testing/db.js` runs them for the tests.
- `docs/money-and-tax.md`: how money moves, what we read about Mexican tax, guests we find, and questions for the adviser and lawyer

## Phase 1 and phase 2

- **Phase 1, now:** your home alone. This page has everything you need to start it.
- **Phase 2, later:** other owners join. Its code and its own steps wait in [`phase2/`](phase2/README.md), and its pages stay closed until you turn it on.

Leave `NEXT_PUBLIC_OPEN_TO_OWNERS` empty for phase 1. Both phases use the same database, so there is nothing to move over later.

## Go live with phase 1

Do these in order. Guests can ask for dates after step 7. Card payment, AI help and the rest can follow whenever you like.

| Step | You need |
| --- | --- |
| Before you start | A name for the site and its domain on Cloudflare, and the answers in step 0 |
| 1 to 5 | Accounts at Supabase, Google Cloud and Cloudflare |
| 6 | A Resend account |
| 7 | Your real rates, tax and cancellation terms |
| 8 | How guests pay you: Zelle, Venmo or bank transfer |
| Card payment, later (phase 1B) | A Stripe account, and a tax adviser's answers (`docs/money-and-tax.md`) |
| AI help, later | An Anthropic API key |

0. **Answers first.** Have these before real guests can book:
   - **Name and domain.** Chosen: Cabo Private Stays, at `caboprivatestays.com`, registered at Cloudflare. The site's name is `BRAND` in `lib/site.ts`; the home's own name is under Set up in the admin.
   - **The building.** May you rent your home yourself, and what must each guest do on arrival?
   - **A Mexican tax adviser.** What do you owe on your own home, including the 4% lodging tax? The questions are in `docs/money-and-tax.md`. Being paid by Zelle or Venmo does not change what is due.
   - **A lawyer.** Have them read the rental agreement and the site's `/terms` and `/privacy` pages before you open. Those two are a plain first version, linked in the footer and by the request button, with their words in `lib/legal.ts`.
1. **Supabase.** Create a project, then run `npx supabase login`, `npx supabase link` and `npx supabase db push`. Under Authentication, set the Site URL to your site, add its `/admin` and `/jobs` addresses to the redirect URLs, keep email sign-in on, and turn on Google (it needs a client ID and secret from Google Cloud). Leave sign-ups on: your first sign-in creates your account, and an account that is not on a home sees nothing. Its built-in email is only meant for testing; see Email below.
2. **Turnstile, the spam check.** Create a widget for your domain in the Cloudflare dashboard. It gives you two keys: a site key and a secret key.
3. **Settings.** Copy `.env.example` to `.env.production.local` and fill it in with real values. Use a long random value for `SYNC_KEY`. Leave the Stripe lines empty for now. Two lines need care:
   - `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` start as Cloudflare's test keys, which let anyone through. Put your own two in. Test keys start with `1x`, `2x` or `3x`, and the real site refuses every request while the secret is one of them.
   - `SITE_URL` must be your site's exact address, such as `https://caboprivatestays.com`. The spam check is refused on any other address, `www` included.
4. **Photos.** Turn on R2 in the dashboard, then create a bucket named `cabo-direct-photos` in the dashboard. Create a second one named `cabo-direct-proofs` for the photos your cleaner sends you, and never give that one a public address. After you deploy, add your photos under Set up in the admin.
5. **Deploy.** Sign in with `npx cf auth login`, then run `npm run deploy`. Add your domain to the Worker. The calendar sync then runs every 15 minutes. Once booking is on, send one test request on the real site to see that the spam check passes.
6. **Email and first sign-in.** Set up Email below now, or nobody hears about requests. Then sign in at `/admin` and give yourself full access in Supabase's SQL editor:
   `insert into admins select id from auth.users where email = 'you@example.com';`

   Then open Set up, then Settings, then People, and add your own email first, so you are the home's main owner. Only the main owner can say how guests pay.
7. **Prices and booking rules.** Refresh `/admin`, then open Dates & prices, then Prices, and enter real prices. While “Show my prices to guests” is off, they are only the suggestion you see when you say yes. Then open Set up, then Settings, then Booking rules: write your own cancellation terms, add a contact email (it shows on the site), check your tax, switch on “My prices are right. Let guests book”, and press Save. Until then prices say “Sample rates.” and the database refuses requests. It also refuses to open booking on empty or sample terms, and closes it if your terms are later erased.

   The rental agreement is further down the same page. It stays off until you fill in its [brackets] and turn it on.
8. **How guests pay you (phase 1A).** Leave card payment, under Booking rules, on Straight to you. Open Bookings, then Payments, and fill in Zelle, Venmo or your bank. Then open Set up, then For your guests, and write how to get in, the WiFi and whom to call. For each guest:
   1. They ask for dates. Press Approve on Today, with the price if yours are not shown, and they get an email. Questions go back and forth under Bookings, then Messages, and on their private page.
   2. Their private page asks them to sign the agreement, if you turned it on, then shows how to pay you. They press “I have sent it”.
   3. You look in your bank or app. When the money is there, press It has arrived on Today. They get an email, and how to get in opens near arrival.

   Venmo asks people who take payment for rentals to use a business profile. Zelle and Venmo limit how much a guest can send, so offer a bank transfer too. If a guest who paid you directly cancels, send the money back yourself; the site does not remind you. Until cards are on, you also arrange any damage deposit with the guest yourself.

### Card payment (phase 1B)

In Stripe, add a webhook to `/api/stripe-webhook` for `checkout.session.completed` and copy its signing secret. Fill in `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, turn on their two lines in `cloudflare.config.ts`, and deploy. Test with Stripe test keys, then open Booking rules, then Take cards later, and choose By card, once you say yes, or By card, straight away. Your Zelle and Venmo details then disappear from the pages of guests who find the home here.

Card payments go straight to your own Stripe account, so there is no bank to connect here. Only guests who find the home on the site pay by card. Guests you send pay you directly, in the way you write under Bookings, Payments, and you mark those stays as paid.

When a paid stay is cancelled, refund it in Stripe, then press I have refunded them under Payments. The reminder stays until you do.

A damage deposit keeps the guest's card with Stripe while they pay; nothing is held or charged. You ask for an amount on the stay, then charge it or say no there, and the card is removed two weeks after the stay. Guests must have agreed to this in the rental agreement, so have a lawyer check that part.

### Email

Guests and owners both get email, sent through Resend.

1. Make a Resend account just for this, add your domain there and copy the DNS records it gives you into Cloudflare. Wait until Resend says the domain is verified.
2. Create an API key. Fill in `RESEND_API_KEY` and `EMAIL_FROM` (such as `Cabo Private Stays <hello@caboprivatestays.com>`), and deploy. Their lines in `cloudflare.config.ts` are already on.
3. In each home, add a contact email under Booking rules. Guests' replies go there, and guests are not emailed without it.
4. Sign-in links: in Supabase, open Authentication, Email, SMTP Settings and enter host `smtp.resend.com`, port `465`, username `resend`, the API key as the password, and the same sender.
5. Sign-in email design: in Supabase, open Authentication, Emails. In both Magic link and Confirm signup, set the subject to `Your sign-in link` and paste all of `supabase/templates/sign-in.html` as the body. Paste it again whenever that file changes; a deploy does not do it.

Guests hear when a request arrives and when it is approved or declined. Owners hear about new requests, payments, double bookings and calendars that stop syncing, at the address they sign in with. A failed email never stops a booking. If an email to a guest fails when you answer them, the admin says so. A failed alert to you does not show, so look at Today now and then. Resend's free plan allows 3,000 emails a month and 100 a day.

### AI help

Fill in `ANTHROPIC_API_KEY`, turn on its line in `cloudflare.config.ts`, and deploy. It answers questions under Ask, drafts guest replies inside a stay, and writes a home's page from a listing the owner pastes. It can suggest answering a request, writing to a guest, changing a price, adding a stay, closing nights, marking a payment as arrived or ticking a job; the owner's tap makes the change. It uses a small, cheap model (`AI` in `lib/server/limit.ts`), so a question should cost well under a cent. Stays, guest names, guest messages and your private notes are sent to Anthropic, which may keep them for up to 30 days. The email and phone boxes are left out, but anything a guest types into a message is sent as written. AI help and page drafts share 60 uses a day for each home, so costs cannot run away.

### Channels

Each channel card in the admin has its steps. In short: paste the channel's calendar link and press Save. Our link then appears; paste it into the channel. Turning a channel off makes that link show the next two years as taken. Calendar links carry dates only: no prices, guest names or messages. Channels refresh them on their own schedule, so a double booking is still possible in the gap; it appears on Today and at the top of Bookings.

### Direct connection (paid, optional)

Calendar links are free. A direct connection through Beds24 also sends prices, minimum stays and taken dates to Airbnb, Vrbo and Booking.com, and brings back each stay with the guest's name, amount and fee, every 15 minutes. In December 2026 Beds24 listed €14.90 a month, plus €3 for each home and €0.65 for each site it is connected to: about €20 for one home on three sites, about €64 for ten. Not tested with a real account.

1. Before paying, ask Beds24 support in writing: may we use one account for homes with different owners, does its Vrbo connection work for homes in Mexico, and can each owner's Vrbo be in the same account?
2. Open an account in our own name. Add the home as a property with one room, in US dollars.
3. Under Marketplace, API, make an invite code that can read and write bookings and inventory, and read personal and financial booking details. Trade it for a refresh token within a day: `curl -H "code: <code>" https://api.beds24.com/v2/authentication/setup`. Put the `refreshToken` in `BEDS24_TOKEN`, turn on its line in `cloudflare.config.ts`, and deploy.
4. In the admin, open Set up, then Settings, then Who can see your home, then Direct connection, and follow its steps.
5. Check one night of each kind on the real listing: free, taken here, and a season price.

### Get found

Do this last, once the site is on its own domain with real prices.

1. Add the domain in [Google Search Console](https://search.google.com/search-console) and submit `https://caboprivatestays.com/sitemap.xml`. Check there that the site is included in Google's AI search features.
2. Import it from there into [Bing Webmaster Tools](https://www.bing.com/webmasters). Other search tools use Bing's results too.
3. In Cloudflare, under Security, Settings, "AI Crawler and Agent access policies", keep Search and Agents on Allow.
4. Ask for the front page and two guides to be indexed. New sites can take weeks to appear, and nobody can promise a position.
5. Links from real places help most: the owners' own pages, travel advisors, local businesses.
6. Give travel agents and wedding planners you know their own link: Bookings, then Invite a guest, then Partner link. You choose each one's commission. It counts who they send and what you owe them, and you pay them yourself.

### Owners' own assistants

Owners can connect an assistant they already use, such as Claude, ChatGPT or Muse. It needs no key of ours.

1. In Supabase, under Authentication, open OAuth Server and turn it on. Set the authorization path to `/connect`, and allow dynamic client registration.
2. Check that the Site URL is your site, and add `/connect**` on your site to the redirect URLs.
3. In your assistant, add a custom connector with the address `https://<your site>/api/mcp`. It opens `/connect`, where you sign in and choose what it may do.
   - **Composio:** add it as a custom MCP app at `dashboard.composio.dev`, with the same address. If it asks where to sign in, that is `https://<your Supabase project>/auth/v1/.well-known/oauth-authorization-server`. Our site also passes that answer on at `/.well-known/oauth-authorization-server`. Not tried with a real account yet.
4. Test it on one home before telling owners: ask who is coming next, then ask it to close a night and check that it waits for your yes.

`npx supabase db push` also sets the check that keeps an assistant's sign-in away from everything else. To see that it is on, call any table with an assistant's token: the answer must be "An assistant cannot open this." Check too that changing the account itself (`PUT /auth/v1/user`) with that token is refused, with a 403. Do both again after restoring the database from a backup.

## Not built yet

- Messages from Airbnb, Vrbo and Booking.com guests in the admin, and creating listings there.
