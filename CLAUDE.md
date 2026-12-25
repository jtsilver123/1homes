# Direct booking for homes in Cabo

Guests browse homes and book direct. Owners get one admin that brings Airbnb, Vrbo and other channels together, with AI helping to run it. We are software for owners, not their property manager (decided): the owner, or people they hire, look after the home; AI does the daily admin; we approve owners, handle refunds and problems, and bring in owners and guests.
Feel: calm, natural and clean, with natural materials, large imagery and uppercase sans headings. Delightful to use. It may share the mood of nature-led hotels such as 1 Hotels, but it is its own brand: never copy their name, logo, wording or layouts, and use only the photos listed under The story.

Luxury homes only, by invitation: we approve each home before guests see it. Wording and design stay understated and high-end, with no bargain language. Say what is true rather than calling it luxurious. Guests must see at once that they can book here; in phase 2, owners get a quieter `/owners` page to list a home or join the private community.

This repo is public. Keep addresses, guest details, keys, real calendar links and owner contact details out of it.

## Two phases (decided)

- **Phase 1, now: our own home alone.** The family acts as the owner. Everything about other owners is hidden: `/owners`, `/join`, the community, Hacienda as a place to list or browse, the word Superadmin, fees and applications.
  - **Phase 1A, first: no card payments.** Guests ask, we say yes, and they pay us directly by Zelle, Venmo or bank transfer. Their stay page shows our words (Money, Payments) and an "I have sent it" button; Today shows every unpaid stay until the guest leaves or we press "It has arrived", which also emails the guest. Someone must look in the bank or app first: the button is only the guest's word.
  - **Phase 1B, next: cards.** Under Rates, "How guests pay" changes to card, either after our yes or straight away. Stripe marks the stay paid, so there is less back and forth. The how-to-pay words then hide by themselves (`0028_paid_to_us.sql`, `paysOwner` in `lib/found.ts`).
  - The direct words show only on stays with no fee, so phase 2 never sends a guest we found around us.
- **Phase 2, later: other owners join.** We are then both Superadmins and the owners of our home.
- One switch moves between them: `OPEN` in `lib/phase.ts`, from `NEXT_PUBLIC_OPEN_TO_OWNERS`, which is off unless it says `yes`. Phase 2 stays built, so hide things with the switch and never delete them. Keep `test/phase.test.js` passing.
- Code only phase 2 uses lives in `phase2/`, with its steps in `phase2/README.md`. Anything new that is about other owners goes there and behind the switch. The test lists the few places phase 1 may use that folder. Code both phases need stays in `components/` and `lib/`. The database is one numbered set of files for both: never split it.
- Our home is marked `ours` in its settings (`0027_ours.sql`, only we can set it): no fee, no payouts, because card payments are already in our own Stripe account, and its owners see their guests' contact details at once. This stays true in phase 2.
- The Hacienda spa and gym still show in phase 1, because guests at 1 Homes may use them.

## Stack

- React and Next.js (App Router, TypeScript)
- Supabase: Postgres, owner sign-in, access rules
- Resend for every email, to guests and owners, and for Supabase's sign-in links
- Cloudflare: Workers through vinext (Cloudflare's recommended way to run Next.js; settings in `cloudflare.config.ts`), R2 for photos, Cron Triggers for calendar sync, Turnstile on the request form, DNS

## The story

- Homes at two properties: 1 Homes, and Hacienda Beach Club & Residences. Each side of the site, and each owner's admin, has its own look (all from its one entry in `lib/properties.ts`). The looks are ours: name the property in plain text, never use its logo or branding, and keep the "not affiliated" line in the footer.
- Only these two properties for now, more later. To add one: add its entry to `PROPERTIES` in `lib/properties.ts` and nothing else. Never write a property's name or id anywhere else in the site's code; `test/direct.test.js` checks this.
- Guests start on 1 Homes. The toggle to Hacienda appears by itself once a home on each side is live.
- What a guest may use is set per property. 1 Homes guests: 1 Homes' pools and beach, and Hacienda's spa and gym. Hacienda guests: Hacienda's pool, beach, spa and gym.
- A home's own plunge pool and terrace are private: show them with the rooms, never under Pools and building. Only photos named as shared (such as "Shared pool") go there.
- Pools and building shows each property's shared places from `shared` in its entry in `lib/properties.ts`. The owner says we have permission to use photos of them from the two properties' own sites. Those sites mix in private pools ("Villa 5", "Personal pool") and other cities' hotels, so check each photo's caption and file name first, and leave out logos and signs.
- Cabo guides (`lib/guides.ts`, at `/cabo/<slug>`) each answer one thing guests search for, with the answer first, sources and a checked date. Say only what a source says, recheck yearly (whale dates every December), and add few: many thin pages hurt us in search. The same guide in another property’s look points search engines at the one under `/cabo`.
- Search: Google's own advice is that AI search needs nothing special, so facts live in the page text and in structured data that matches it. No made-up ratings, exact address or map point. `/llms.txt` is only a small extra. Private pages say noindex and must not be blocked in `app/robots.ts`, or search engines cannot see that. Keep `test/guides.test.js` passing.
- Each part of a home is its own page (`/homes/<name>/rooms`, `/building`, `/book`) and Cabo has `/cabo`, not one long scroll. Every page leads on to the next and to booking.
- A home can have a floor plan guests tap, at the top of Rooms (`lib/plans.ts`, named by `plan` in its settings). It uses the home's own photos and words. Draw only what the owners confirm, and keep "not to scale" on it. For the first home: ocean left, marina right, the marina balcony runs along both back bedrooms, and the entry, laundry, half bath and the third bedroom's bath are separate rooms in a row, left to right, and those two baths share a wall. The kitchen is closed to the foyer and its hallway; it opens only to the dining side. The terrace is one L shape: it wraps the back left corner, from the plunge pool along the living room, with sliding glass that opens anywhere along both sides and no fixed doors. In the main bath the shower is in the top right corner of the drawing, the toilet in the bottom right, and the tub between them.
- Shapes are soft: pill buttons, rounded cards, arches on the Hacienda side. Small interactions should mean something, such as the calendar's ribbon of nights, and stop when the visitor asks for less motion.
- Guests want to book fast, understand everything and feel expected. A confirmed or requested stay has a private page at `/stay/<key>`; door codes and similar show there only near arrival. How to get in also waits until a stay booked here is paid in full; Today asks the owner to mark it when a guest paid another way.
- Owners want little to do. The admin opens on Today: who is there, what is waiting, what comes next.
- Every home has one main owner, who alone handles the bank and who else has access, and up to five more owners, such as family (`0035_more_owners.sql`). A couple shares one profile in the community with both names on it.
- Owners can invite a guest to book direct or another owner to list. They send the link themselves.

## Decisions to keep

- The database sets prices and blocks overlaps. `quote()` exists in both `supabase/migrations/0012_direct.sql` and `lib/pricing.ts`; change them together. `test/db.test.js` compares the two and must keep passing.
- Guests request dates and an owner approves. Under Rates, "How guests pay" has three choices: straight to the owner, by card after the yes, or by card straight away. Only we can change it.
- Rate suggestions and open-week notes (`lib/advice.ts`) come from the home's own calendar, say why, and never change a price by themselves.
- The official rate (`lib/server/official.ts`, `beside` in `lib/advice.ts`, `0029_official.sql`, `0032_official_auto.sql`, `0033_name_and_full_price.sql`): once a week, and when an owner taps Look now, we read the building's lowest online price for a home of the same size from its booking page, and Rates shows it beside theirs with the date. The owner says 1 Hotels agreed to this (December 2026), because its public terms forbid it: keep that agreement in writing, and stop if they ask. Keep it slow and under its own name. Which rooms count is `official` in `lib/properties.ts`. Compare what a guest pays, a night before tax: their price and 15% service charge against ours and our cleaning fee (`beside`). Rates says who is cheaper and suggests a price about 5% below theirs. Hacienda needs its own price source. An owner can also type a price in. It never changes a price by itself, and has its own table because guests can read settings. Keep `test/official.test.js` passing.
- Coming back, passing it on and inviting past guests are for direct stays only. Airbnb's rules keep its guests' current and future bookings on Airbnb.
- Once the owners approve, the guest's stay page has a card button if card payment is on, or says how to pay the owner directly. The amount always comes from the database.
- A travel advisor's commission is a % of the nights, saved on the stay; the owner pays it themselves. We write to the advisor, not their client.
- Invite has two paths. A guest gets the home's general link, a special link (a note, and if the owner likes, exact dates and their own nightly rate) or a gifted stay. Another owner gets an invitation to join. The database applies a special rate only through that link and only for exactly its dates.
- Invite credit: the amount is saved on the invitation, is earned when the new home's first stay is paid out, and covers our fee on the inviter's own payouts until it is used up. Every deduction names its stay. It is never paid out as money. Only we set the amount.
- Each person has one private calendar link per home (`/schedule/<key>.ics`). It never carries names or amounts, and it stops when they no longer have the home.
- "Meet your hosts" on a home's page is the owners' own words and one photo (`hosts`, `hostPhoto` in the home's settings, under Home). "Places we love" (`loved`) works the same way, one place a line. First names only, and never in this public repo.
- The cleaning fee is optional (decided): empty means the nightly price includes it and guests read "cleaning included". Our own home has none.
- A gifted stay is a confirmed stay with a `gift` and a total of 0. The database refuses a price on it, no page shows one, and it stays out of earnings.
- An owner's phone, email and socials each start as only theirs; they choose nobody, friends or all owners.
- `/owners` has two parts: the home (when to stay, when to rent, booked here or on other sites) and the community. One place for both.
- Owners are often older, busy and not good with tech. Use plain words, one clear next step and big buttons, for guests too.
- Never show an owner everything at once. A page opens on the one thing that matters, and the rest waits in a closed row that says what is inside (`More` in `components/admin/shared.tsx`). Today names only the most pressing thing.
- Stay or rent (`stayOrRent` and `bestWeeks` in `lib/advice.ts`) uses only the home's own rates and calendar, and says so. It never claims to know demand.
- The savings calculator on `/owners` (`phase2/lib/compare.ts`) compares the building's rental program, a booking site and us. Its 10% is our real fee, and 40% for a building program is only a starting point owners change. It must show when we cost more, as we do for direct stays against Vrbo alone. Recheck Airbnb's (16% in Mexico) and Vrbo's (12%) fees now and then.
- An owner who joins for the community only has `stayOnly` on their home, so nothing asks them to get it ready to rent. One button on Today changes that.
- `/owners` sells the listing tools and the community. Only claim what is built, and mark made-up numbers as examples.
- A sold stay on any channel blocks those dates everywhere. Channel calendars import sold stays only; owners block dates in the admin, not on a channel.
- Guests an owner brings are free (decided): booked through any link of theirs, typed in by them, or their guest coming back or passing the home on. `sent` on the stay says so. Only the database or our server sets it, and `guard_booking` in `0019_theirs.sql` keeps `our_pct` in step. Guests who find the home here pay the owner's usual fee, and an owner cannot switch one to free. Keep `test/theirs.test.js` passing.
- Guests an owner sends pay that owner directly (decided), so their money never passes through us: no card button, no payout, no card charge (`payable` in `guest_stay`, `0022_direct_pay.sql`). Instant card payment turns them into a request. How to pay is the main owner's own words (`guides.pay`), shown on the guest's page once the stay is confirmed and any agreement is signed, until it is paid. Only the owner's own guests see it, and in phase 1A everyone who books our own home (`0028_paid_to_us.sql`). Nobody else may change it, us included, and it never goes in an email or to any AI. It is wiped when the main owner changes. Keep `test/pay.test.js` passing.
- How an owner's own guests pay (decided): the owner taps bank transfer (first), Zelle, Venmo, Interac or their own card link and fills in a few boxes; `lib/howtopay.ts` writes the guest's words and reads them back. Their own words still work.
- Guests we find (decided; `0026_around.sql`, `lib/found.ts`, `docs/money-and-tax.md`): owners see their name, dates and message, but not their email or phone, until they pay by card. Where we take no card, that is once the owner says yes. Until then both sides write through us (`guest_write`, `write_letter`), with contact details left out. Owners read stays through the `my_bookings` view only; never give them the columns on `bookings` back.
- A guest we found stays ours for 12 months from their first request, even if the owner types them in or sends them a link. The same email, phone or full name keeps our fee (`claim`). The same nights under another name, or a booking-site entry, only asks us to look. Only a Superadmin settles it (`claim_ok`). Someone the owner had before us, or a guest who stayed and was found over 12 months ago, is the owner's own and free.
- Main owners agree to one rule (`owner_rule()` and `lib/rules.ts`, the same words) when they apply, or on Today. Changing the words asks everyone again. A lawyer should write the final words.
- A guest we found is told to pay only on their page, and can warn us privately; owners never see that note. This shows only where there is a fee and card payment is on, so never at our own home. Keep `test/around.test.js` passing.
- A helper is the cleaner or local manager an owner hires. They sign in at `/jobs` and reach only `helper_board()`, `helper_tick()` and the home check functions: dates, guest count, their own jobs and the photos they sent. Never names, prices, messages, contact details, door codes or where a stay was booked, and never `my_homes()`. The main owner adds and removes them. Having one is optional.
- Home checks: a helper or an owner sends photos and a note from `/jobs` or Today (`lib/server/checks.ts`). They live in the private `PROOFS` bucket under `check/`, never under `/photos`. Only the home's owners, the helper who sent them and Superadmins open them. They are deleted after 90 days; a problem nobody has dealt with is kept until they do. Keep `test/checks.test.js` passing.
- Reviews: only a guest who asked for their stay here, was confirmed and has left can write one, from their stay page, once. Never for stays typed in, from booking sites, gifted or booked by an advisor (`typed` on the stay and `may_review` in `0020_help.sql`). Everyone sees a first name, a month and the words. Owners answer and report, and cannot edit or hide one. We take one down only for breaking the rules, with a reason the owner and guest see. An owner can see the guest's stay link, so taking a review down needs a second key (`review_keys`) that only the guest is emailed. Never write or seed a real-looking review. Keep `test/reviews.test.js` passing.
- Local help is a list in the community of people owners use themselves. Owners only; we do not vet, hire or earn from anyone on it, and the page says so. Keep `phase2/test/local.test.js` passing.
- The yearly summary (`lib/yearly.ts`) counts a stay in the year it starts, names no guests, and says what is missing. It is a record, not tax advice. Costs are typed in by owners.
- AI may draft a reply to a guest; only an owner's tap sends it (`lib/server/write.ts`). It goes to direct guests only, is saved in `letters`, and has a daily limit.
- Setting up leans on AI first (decided): under Home, an owner pastes a listing or answers a few questions and AI drafts the page, rules and guest tips (`lib/server/draft.ts`). It uses only what they said, leaves the rest blank, and saves nothing until they have read it. No door codes, addresses or contact details go in it. Keep `test/draft.test.js` passing.
- Every booking, channel, job, payout and calendar link belongs to one home, and the database decides who may touch it. `admins` are us, called Superadmins in the admin. `owners` lists each home's owners by sign-in email; only a confirmed email counts. Keep `test/homes.test.js` passing.
- Only we change a home's status, web address, fees, online payment and Stripe fields. New homes start as drafts, which guests cannot see.
- We start as the only superadmins with the only home, so one live home is the whole site: `/` is that home and the admin opens straight into it. The browse page, home switcher and all-homes view appear by themselves at two homes.
- Owners apply at `/join` with proof that the home is theirs, and a Superadmin approves each one. Approval adds a draft home with them as main owner in one database step; that is what opens the community. Proof lives in its own private bucket (`PROOFS`), never under `/photos`, opens only for the applicant and Superadmins, and is deleted once we decide. We keep only who looked and when. Keep `phase2/test/joining.test.js` passing.
- Owners see us as "our team"; only our own pages say Superadmin.
- Superadmins can see and remove anything posted in the owners' community, and members are told so. Trip dates an owner has not shared stay private from us too.
- Sign-in is Google or an emailed link. No passwords.
- Our fee is saved on each stay when it is booked. A payout is the card payment less refunds, Stripe's charge and our fee, sent by us after the guest arrives, once.
- Owners connect a bank inside our admin with Stripe's embedded forms, styled as ours. We never store bank or identity details.
- Turning a channel off makes our calendar link show two years as taken. It does not remove the listing.
- Each stay shows its source, the platform fee and what we keep. The fee % is saved on the booking.
- The Supabase service role key and Stripe keys stay on the server. Keep the Stripe signature check.
- Booking.com labels real bookings "CLOSED - Not available", so everything in its calendar counts as sold.
- Every confirmed stay gets the same checklist, whichever channel it came from. Due days follow the stay's dates. The jobs live in their own table, not in settings, because guests can read settings.
- AI help comes two ways, with the same tools (`TOOLS` in `lib/server/mcp.ts`): the helper on the Ask page, and a connector at `/api/mcp` for the owner's own assistant (Claude, ChatGPT, Muse). It can answer a request, close or open nights and tick a job. It never touches prices, money, the bank or who has access.
- A change always takes two steps: it is described, then made exactly as described, once, within 15 minutes (`supabase/migrations/0018_assistants.sql`). On the Ask page the second step is the owner's tap, never the AI. The owner's own assistant is told to wait for their yes, which we cannot check, so it starts as look only and the owner is emailed after a change other than ticking a job.
- An owner's own assistant signs in as them through Supabase, so the database treats its token as nobody, except in the four `assistant_` functions. Never let one through elsewhere. The email and phone boxes, door codes and calendar links never go to any AI. The connector also strips contact details a guest typed into a message; the helper does so only while a guest's contact details are still hidden. Keep `test/assistants.test.js` passing.
- Each card payment is counted once (`payments`). Stays are cancelled, never deleted. A new main owner must connect their own bank.
- Moving a stay's dates into the past never opens a review or a payout early: `real_in` and `real_out` (`0023_final_checks.sql`) keep the dates it had. The same file limits unpaid card holds. Keep `test/final.test.js` passing.
- Saving a booking site's calendar link turns it on, and our own link shows only then. A site that is off shows every date as taken, so an owner must never paste our link first.
- A booking site's calendar that suddenly comes back empty changes nothing until the second empty read.
- A failed email must never fail the booking it reports.
- Two emails go to direct guests by themselves (`mails`, `lib/server/daily.ts`): a week before arrival and the day before they leave. The owner reads the words and turns each on. Each goes once per stay, and never holds a door code.
- Rental agreement: guests sign the owner's words on their stay page before paying and before they see how to get in. With card payment straight away they can read it first, and sign after paying. What they signed is kept word for word and nobody can edit it. It cannot go live with [brackets] left in. Whether a stay needs one, and its deposit, are fixed when it is booked (`0024_ready.sql`).
- Damage deposit: we keep the card, with no charge and no hold, because card holds usually end after about 7 days. Only for guests who find the home here, and only once card payment is on. In phase 1A, and for an owner's own guests, the owner arranges it. The owner asks once with a reason, the guest is told, and only a Superadmin charges, never more than was asked. We take no fee on it. The card is forgotten two weeks after the stay. Keep `test/ready.test.js` passing.
- Direct connection to Airbnb, Vrbo and Booking.com goes through Beds24 (`lib/server/direct.ts`, `0025_direct_links.sql`), chosen over Channex because it costs about €20 a month for one home, not $130. Off without `BEDS24_TOKEN` and until a Superadmin turns it on for a home. It reads stays before it sends dates, then checks that closed nights really are closed. A stay missing from its list is never treated as cancelled. Do not advertise it on `/owners` until it works with a real account. Keep `test/links.test.js` passing.
- Until "My prices are right. Let guests book" is switched on under Rates (`sample` in the home's settings), the database refuses every request and prices say "Sample rates." (`sampleNote`).
- Booking opens only on the owner's own cancellation terms (`ownTerms` in `lib/site.ts`, `own_terms()` in `0030_safety_gaps.sql`; keep the two the same). If the terms are erased or put back to the sample, the database closes booking by itself.
- Turnstile's test keys work only on localhost, and a real check counts only on `SITE_URL`'s own hostname (`lib/server/turnstile.ts`).
- AI help and page drafts share 60 uses a day for each home (`use_ai`, `lib/server/limit.ts`). If a use cannot be counted, it is refused. Call `aiLimit` before any new use of AI. Keep `test/gaps.test.js` passing.
- When a stay paid by card is cancelled, we refund it in Stripe and mark it as refunded under Payments (`refunded_at`, which only we can set). The reminder stays until then. Money paid directly is sent back by the owner: we say so when they cancel, with no reminder afterwards.
- A calendar link is private, so a sync error is saved and shown only in our own words, never the raw error.
- Read public values as `process.env.NEXT_PUBLIC_X`, written out in full. They are filled in at build time, so a lookup by name is empty once deployed.
- `request_stay` is only callable by our server, so nobody can skip the Turnstile check.
- Use only accounts the owners connect for this project, never a work account.
- Never use another company's name as ours, or its photos or logos without permission. Permission covers this home's own photos and the shared places at the two properties (see above).

- Our logo is the arch at Land's End with the sun in it (`components/guest/Logo.tsx`, files in `public/brand`). It is ours: keep it unlike 1 Hotels' and Hacienda's.
- The name is Cabo Private Stays, at `caboprivatestays.com` without `www` (decided). Its Supabase and Cloudflare accounts are the owner's personal ones, made for this. Never a work account.

## Still open

- Placeholders: rates, channel fees, minimum stay, cancellation terms, tax. The home has the site's name for now. Owners set the name, photos, beds and amenities under Home in the admin.
- Confirmed by the owner: it is a private condo in a larger building with hotel-style amenities, so keep what is private and what is shared apart, and never call it a house. 3 bedrooms (two with a king, one with two queens), 4 beds, 3.5 bathrooms, up to 8 guests. They own the home and say they are allowed to use its photos from the 1 Homes listing. `public/home/` holds the 11 they picked: two king rooms, a room with two beds, a plunge pool. The listing also shows a second home with turquoise cushions and a firepit; it is not this one, so do not use it.
- Closing nights: "We are staying" is saved as `Owner stay`, which is how the calendar link knows to say "You are here".
- Not tested: real Supabase, Google and email sign-in, real Stripe payments, bank forms and payouts, live Airbnb, Vrbo and Booking.com calendars, real emails, AI help with a real key, the connector with a real assistant, keeping and charging a card for damage, and Beds24. Do not advertise the connector on `/owners` until that works.
- `/terms` and `/privacy` are a plain first version with best guesses, which the owners chose to publish (December 2026) and a lawyer still has to read. Their words are in `lib/legal.ts` and say only what the code does, so change them with the code and update the date. They are written for phase 1; phase 2 needs new words. Keep `test/legal.test.js` passing.
- Not built: booking sites' messages in the admin, and creating listings there.
- The rental agreement in `lib/agreement.ts` is a starting point with [parts] to fill in. A lawyer must read it, and 1 Homes may need its own form.

## Owners and money

- Owners are typically one person or a couple, from the US or Canada. Some only stay in their home and do not rent.
- Stays from Airbnb, Vrbo and other platforms are free for owners (decided). The database has no fee for them. We only earn on direct stays.
- Owners type in what a platform paid them, because its calendar shows no prices.
- Our own home pays no fee (see Two phases).
- A guest who finds the home on our site: 10% of what the guest pays (decided; `0021_our_fee.sql` makes it the default for every other home). Guests the owner sends: free (decided), and they pay the owner directly. No setup or monthly fee, and the community is free. We do not sell cleaning or management.
- An owner who brings another in gets a set credit with us (agreed; the amount is ours to choose and starts empty, which means off). For owners who do not rent, something small in Cabo, such as a dinner, is only an idea.
- 1 Homes' own rules (an undated PDF on its site) say owners may rent only through an "approved rental company", that outside property managers are not allowed on the property, that every guest is registered with the concierge first, and that a 3-bedroom sleeps at most 8 with a charge for extra guests. Being software may not settle this, since we take bookings and payments. Ask the building and a lawyer before going live.
- Our payouts hold back no Mexican tax. In phase 1A, ask what we owe on our own home and about the 4% lodging tax before the first paid stay. Do not turn on card payments for real until a Mexican tax adviser has answered the questions in `docs/money-and-tax.md`.
- Ask Beds24 in writing, before paying, whether one account may serve homes with different owners and whether its Vrbo connection works in Mexico.
- Owners' community (profiles, chat, events, who is in Cabo): the plan is in `phase2/community/plan.md`.

## Order of work

Built: the site, admin, emails, calendar sync and card payment. Left, in order, with the steps in `README.md`:
1. Answers from the building, a tax adviser and a lawyer (including the terms and privacy pages). 2. Connect Supabase and test owner sign-in. 3. Turnstile, photo storage and deploy. 4. Resend, with real emails. 5. Real rates and terms. 6. How guests pay us (phase 1A), and one real stay from request to "It has arrived". 7. One real booking site calendar. 8. Phase 1B: Stripe in test mode, then for real.
