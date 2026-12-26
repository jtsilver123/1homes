# Phase 2: other owners join

Everything only phase 2 uses is in this folder. It is built and tested, and off. Nothing here needs building again: finish the list below, turn it on, and invite owners.

## Before you turn it on

- [ ] The tax adviser has answered the questions in `docs/money-and-tax.md`. Our payouts hold back no Mexican tax.
- [ ] A lawyer has written the final words of the owners' rule (`lib/rules.ts` and `owner_rule()` in the database) and read the rental agreement.
- [ ] The buildings accept owners renting this way.
- [ ] Card payment works at our own home (phase 1B in the main `README.md`). Guests we find for other owners pay by card; that is how our fee is collected.
- [ ] Stripe Connect is on (see Paying owners).
- [ ] The first real stays at our own home went well: a request, a card payment, a calendar and an email.

## Turn it on

1. In Supabase, add your site's `/join` address to the redirect URLs.
2. In `.env.production.local`, set `NEXT_PUBLIC_OPEN_TO_OWNERS=yes` and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`.
3. Run `npm run deploy`.
4. Sign in at `/admin` and choose what an owner earns for inviting another (see Invite credit).
5. Open `/owners` and `/join` as a visitor and check they read well.

That opens `/owners`, `/join`, Hacienda as a place to list, and the Superadmin pages. The community appears by itself once a home other than ours has an owner. To go back, empty the first setting and deploy again. Nothing is lost either way: the database is the same in both phases, and our own home keeps paying no fee.

## What is here

| Folder | What it holds |
| --- | --- |
| `owners/` | The `/owners` page and its savings calculator |
| `join/` | The `/join` sign-up, with proof of ownership |
| `community/` | Profiles, friends, chat, events, local help and the Monitor page. `plan.md` is the plan behind it |
| `admin/` | Superadmin pages (all homes, applications, invite credit) and the bank forms owners use to be paid |
| `lib/`, `store/`, `server/` | The rules, data calls and server code behind those |
| `test/` | Their tests, which run with every other test |

## Where phase 1 meets it

Phase 1 uses this folder in these places only. `test/phase.test.js` fails if another one appears.

- Pages: `app/owners/page.tsx` and `app/join/page.tsx` answer "not found" while the switch is off.
- Addresses: `/api/apply`, `/api/join`, `/api/join/decide`, `/api/join/proof`, `/api/bank`, `/api/payout` and `/api/profile-photo` refuse while it is off. `/api/sync` also deletes applicants' documents we have finished with; with none, it does nothing.
- Admin: `components/admin/AdminApp.tsx`, `components/admin/Setup.tsx`, `components/admin/Today.tsx` and `components/admin/Payouts.tsx` show their phase 2 parts only when it is on, or for a home that is not ours.
- Emails: `lib/server/email.ts` writes the ones applicants get.

These stay outside the folder because both phases use them: the database (`supabase/migrations/`, one numbered order that must never be split), `lib/properties.ts` (Hacienda's spa and gym are open to our own guests), `lib/found.ts` and `lib/rules.ts`.

## Before other owners join

Rewrite `/terms` and `/privacy` (`lib/legal.ts`) with a lawyer. They say that “we” are the owners of the home and that guests pay us directly, which is true only for our own home.

## More homes and owners

While there is one home, open Set up, then Settings, then Who can see your home, then Add another home. Once there are two, choose All homes, then Add a home. Give its name, property (1 Homes or Hacienda) and web address. It starts as a draft that guests cannot see, with its own rates, channels, checklist and calendar links. Under Set up, Settings, People, add its owners; the first is the main owner. Under Set up, Settings, Booking rules, open Take cards later and choose By card, once you say yes; a new home starts with no card payment. Make it live under Set up, Settings, Who can see your home when it is ready. Guests see the toggle between the two properties once each has a live home. Owners sign in with Google or an emailed link, using that address. Only a Superadmin can change a home's web address, status, fees or online payment.

## Owners who apply

Owners join at `/join`: they sign in, say who they are and which home is theirs, and add a document that shows it. Superadmins get an email and answer under Owners who applied, in All homes (or under Set up, Settings, Who can see your home while there is one home). Open the document, then approve, ask for something more, or decline. Approving adds a private draft home with them as its main owner, which opens the admin and the community to them; guests see nothing until you make the home live. Documents are deleted when you decide, with the 15-minute schedule trying again if one could not be.

## Paying owners

Turn on Connect in Stripe and accept its platform terms. Set `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, then build and deploy again. Owners with a US or Canadian bank connect it under Payments without leaving the admin; Stripe keeps their bank and identity details, and may open a small window to confirm who they are. Once a guest has arrived, a Superadmin presses Pay owner: the card payment, less Stripe's charge and our fee, goes to the owner's Stripe balance and then their bank. Payouts cover stays paid for by card here. Airbnb and the others pay owners themselves, and we take no fee on those stays. Guests an owner sends pay that owner directly, also with no fee.

Refund a guest before paying the owner. When a paid stay is cancelled, refund it in Stripe, then press I have refunded them under Payments; the reminder stays until you do. After a payout, get the money back in Stripe by reversing the transfer. When a home gets a new main owner, its bank connection is cleared and they connect their own.

This does not cover the damage deposit: after a Superadmin charges a guest for damage at another owner's home, send that owner the money in Stripe yourself.

## Invite credit

Under All homes (or Set up, Settings, Who can see your home while there is one home), set what an owner earns for bringing in another. Empty means off. It is earned when the new home's first stay is paid out, and covers our fee on their next payouts until it is used up.
