/* The words on /terms: a plain first version that a lawyer still has to read. Each line says only what the site really does,
   so change it here when the code changes, and update the date. They are written for phase 1, our own home. Before other owners join, they need new words.
   There is no privacy page yet: its draft is with the owners and their lawyer, and it goes up only when they say so. */
export const UPDATED = '2026-12-25';

/** A heading, its paragraphs, and sometimes a list of names and what each means. */
export interface Part { h: string; p?: string[]; list?: [string, string][] }
export interface Words { path: string; title: string; about: string; lead: string; parts: Part[] }

export const TERMS: Words = {
  path: '/terms', title: 'Terms', about: 'How asking for dates, paying and staying work when you book the home direct with its owners.',
  lead: 'These are the terms for using this site and asking to stay. Please read them before you send your dates.',
  parts: [
    { h: 'Who rents you the home', p: ['The home is a private condo in a larger building. It is rented to you by the owners of the home. In these terms, “we” means the owners of the home, who also run this site. We are not the building or a hotel.'] },
    { h: 'Asking for dates', p: ['When you send your dates, you are asking to stay. It is not a booking yet. Nothing is charged, and your dates are not held for you.', 'Your stay is booked when we say yes. We may also say no. If the booking page offers card payment straight away, it says so before you send anything, and your stay is booked once your payment goes through.', 'Please ask only if you are an adult, and give your real name and an email address you read.'] },
    { h: 'The price', p: ['We set the price. You see the nights, the cleaning and the total in US dollars before you send your dates. If the price says that taxes are not included, please ask us about them.', 'Prices marked as sample rates are only examples. You cannot book until we have replaced them with our real prices.'] },
    { h: 'How you pay', p: ['When you pay us directly, for example by Zelle, Venmo or bank transfer, your private stay page says how. It shows this once we have said yes and you have signed the rental agreement, if your stay has one.', 'Please pay only in the way your private stay page says. If anyone sends you other payment details, do not pay. Write to us first, using the contact on this site.', 'Pressing “I have sent it” tells us to look for your payment. We mark your stay as paid once it has arrived. How to get into the home appears on your page near your arrival, once your stay is paid in full.', 'If your page offers card payment, you pay on Stripe’s secure page.'] },
    { h: 'If your plans change', p: ['The cancellation terms are the ones shown with the price when you book. Please read them before you send your dates.', 'You can cancel a request on your stay page until we answer it. To cancel a stay that is booked, write to us.'] },
    { h: 'Staying in the home', p: ['Some stays need a rental agreement. You sign it on your stay page after we say yes, or after you pay if you paid by card straight away.', 'Please follow the house rules shown on this site, and the rules of the building. Bring no more guests than you told us about. If your group changes, ask us first.', 'If there is a damage deposit, you see the amount and how it works before you send your dates.'] },
    { h: 'Pools, beach, spa and gym', p: ['The shared pools, the beach, the spa and the gym are run by others, not by us. What is open, and any rules or charges, can change. Ask us before you travel if one of them matters to your trip.'] },
    { h: 'Reviews', p: ['If you asked for your stay here yourself, you can write about it once you have left. Please be honest, use your own words and leave out private details about other people.', 'Your review shows your first name and the month you stayed. We may answer it, but we cannot change your words. We take one down only for breaking these rules, and your stay page then says why. You can take yours down with the link we email you.'] },
    { h: 'Your private stay page', p: ['Your stay page opens with a private link and no password. Anyone who has the link can see your stay and use the page, so share it only with your group. If you think someone else has it, write to us.'] },
    { h: 'This site', p: ['We try to keep this site correct and working, but we offer it as it is. It can have mistakes, and it can be out of reach at times. Facts about Cabo and about places run by others can change.', 'As far as the law allows, we are not responsible for losses caused by mistakes on this site, by the site being out of reach, or by places and services run by others.', 'Nothing here takes away rights the law gives you, or a responsibility the law does not let us limit.'] },
    { h: 'Changes to these terms', p: ['We may change these terms. The date below shows when we last did. The terms shown when you sent your dates are the ones that count for that stay.'] },
  ],
};
