# Money, tax and guests we find

Notes from December 2026. The tax part comes from unofficial copies of the law and from tax guides, not from an adviser. **Nothing here is tax or legal advice.** Have a Mexican tax adviser and a lawyer confirm it: for our own home, before the first paid stay; for other owners, before any real card payment.

## How money moves

| Who the guest is | How they pay | Our fee |
|---|---|---|
| Books our own home, before cards are on (phase 1A) | Straight to us: Zelle, Venmo or bank transfer | None |
| Finds our own home, once cards are on (phase 1B) | By card, straight into our own Stripe account | None |
| Finds another owner's home on our site (phase 2) | By card, on their stay page | 10% of what they pay |
| Sent or added by the owner | Straight to the owner | None |
| Airbnb, Vrbo, other sites | That site | None |

**A guest we find for another owner (phase 2).** The card payment goes to our Stripe account. It waits there until the guest arrives, then we press Pay owner. Stripe's card charge and our 10% come off, and the rest goes to the owner's bank. The owner connects a bank once, inside our admin.

Example for a $10,000 stay: card charge about $290 (2.9% + 30¢, US cards), our fee $1,000, the owner gets about $8,710. Stripe also charges us for payouts, roughly $25 here (0.25% + 25¢, plus $2 for each month an account is paid). We keep about $975. Check these prices with Stripe.

Refunds and card disputes come to us first. This needs a new Stripe account for this business. Connect is needed only in phase 2, to pay other owners. None of it has been tested with real money.

**An owner's own guest.** We only show the owner's instructions. The owner chooses:

- Bank transfer or wire: our first suggestion, best for large amounts.
- Zelle: US banks only, with daily limits, and hard to get back once sent.
- Venmo: US only. Its help pages say payment for goods and services needs a business profile, or the guest marking it as a purchase, with a small fee. It may reverse other payments.
- Interac e-Transfer: Canadian banks only, in Canadian dollars, with limits.
- Their own card link from Stripe, Square or PayPal: about 3%, and the owner handles refunds and disputes.

The owner looks after their own taxes on these stays.

## Phase 1A: guests pay us directly

Taking Zelle or Venmo does not change what tax is due on the rent. Ask the adviser what we owe on our own home, and about the 4% lodging tax, before the first paid stay.

## Mexican tax: what we read

- A platform that collects the guest's money must hold back tax for the owner, even if it is a foreign company (income tax law, articles 113-A and 113-C; VAT law, article 18-J). We found no minimum size.
- Owner with a Mexican tax number (RFC): 4% income tax and 8% VAT. Without one: 20% and 16%.
- On $10,000 plus $1,600 VAT, that is $1,200 held back with an RFC, or $3,600 without.
- A foreign platform may have to register within 30 days, name a legal representative and a Mexican address, and get an e-signature. Returns are due by the 17th and a report by the 10th of each month. Owners get receipts within 5 days of month end.
- A platform that does not collect the money may still have to report owners' details (18-J, part III).
- One law firm says owners who live outside Mexico come under other articles (153 and 158: 25% of the gross rent) instead. The law we read does not say so clearly.
- Paying to a foreign bank account may raise the VAT held back to all of it (2026 revenue law, article 25). Not confirmed.
- Baja California Sur lodging tax is 4%. Los Cabos also has an environmental charge of about 2 UMA for each occupied unit. Who collects them when we take the payment, and whether the charge is per night or per stay, is not confirmed.
- In the US, a 1099-K is due only above $20,000 and 200 payments in a year. Who would file it is not confirmed.

**Not built:** our payouts hold back no Mexican tax and make no tax reports.

## Questions for the Mexican tax adviser

1. Must we register and hold back tax, and at what rate for owners from the US and Canada?
2. **Most important:** does that change if the card payment goes straight to the owner's own Stripe account and only our 10% comes to us?
3. What must we report when a guest pays the owner directly?
4. Who collects the 4% lodging tax and the Los Cabos charge?
5. Do we owe VAT on our 10%?

## Stopping bookings from going around us

What is built, for other owners' homes. Our own home has no fee, so its guests' contact details show at once:

1. **Contact details wait.** Owners see a found guest's name, dates and message. The email and phone appear once the guest pays by card, or on arrival day. Where we take no card, they appear once the owner says yes. Until then they write to each other through the site.
2. **We remember who found whom.** For 12 months from the first request, a stay the owner adds for the same email, phone or full name keeps our 10%, and we get a note on Today to check it. The same nights under another name are only flagged. We can make a stay free with one tap.
3. **One rule.** Main owners agree to it when they apply, or on Today. We keep the words they saw and when.
4. **Guests know why to pay here.** Their page says to pay only there, and has a private note to our team if someone asks them to pay another way.
5. **It ends.** After 12 months a guest who stayed is the owner's own, with no fee.

What it cannot stop:

- A home's public contact email is in the page footer, so a guest can write to it.
- An owner can add a stay under a made-up name and different dates.
- An owner can lower the price and ask for the rest elsewhere.
- Contact details written out in words, or as a social media name, are not caught.
- Someone the owner knew before but never added here can look like ours. The owner tells us and we fix it.

## Questions for the lawyer

1. Is the 12-month rule fair and enforceable in Mexico, the US and Canada? Please write the final words. Ours are in `lib/rules.ts` and `owner_rule()`.
2. What may we do if an owner breaks it: charge the fee, or close the account?
3. Is a tick box enough, or does each owner need to sign?
4. May we hold back a guest's contact details from the owner, and does our privacy notice cover passing messages on?
5. The rental agreement and the damage deposit words, and 1 Homes' rule about an "approved rental company".

## Sources

- https://help.venmo.com/cs/articles/buying-and-selling-on-venmo-faq-vhel138
- https://help.venmo.com/hc/en-us/articles/217532097-Fees
- https://www.zelle.com/faq/small-business
- https://mley.mx/LISR/articulo/113-A/
- https://mley.mx/LISR/articulo/113-C/
- https://mley.mx/LIVA/articulo/18-J/
- https://ibg.legal/articles/renta-vacacional-en-los-cabos-isr-iva-impuesto-al-hospedaje-y-retencion-de-plataformas/
- https://www.admify.com.mx/impuestos-airbnb-mexico
- https://www.airbnb.com/help/article/2288
- https://www.irs.gov/newsroom/form-1099-k-faqs
