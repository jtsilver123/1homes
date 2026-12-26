/* The words on /terms and /privacy: a plain first version that a lawyer still has to read. Each line says only what the site really does,
   so change it here when the code changes, and update the date. They are written for phase 1, our own home. Before other owners join, both need new words. */
export const UPDATED = '2026-12-26';

/** A heading, its paragraphs, and sometimes a list of names and what each means. */
export interface Part { h: string; p?: string[]; list?: [string, string][] }
export interface Words { path: string; title: string; about: string; lead: string; parts: Part[] }

export const TERMS: Words = {
  path: '/terms', title: 'Terms', about: 'How asking for dates, paying and staying work when you book the home direct with its owners.',
  lead: 'These are the terms for using this site and asking to stay. Please read them before you send your dates.',
  parts: [
    { h: 'Who rents you the home', p: ['The home is a private condo in a larger building. It is rented to you by the owners of the home. In these terms, “we” means the owners of the home, who run this site under the name Cabo Private Stays. We are not the building or a hotel.'] },
    { h: 'Asking for dates', p: ['When you send your dates, you are asking to stay. It is not a booking yet. Nothing is charged, and your dates are not held for you.', 'Your stay is booked when we say yes. We may also say no. If the booking page offers card payment straight away, it says so before you send anything, and your stay is booked once your payment goes through.', 'Please ask only if you are an adult, and give your real name and an email address you read.'] },
    { h: 'The price', p: ['We set the price. If the site shows prices, you see the nights, any other charges and the total in US dollars before you send your dates. If it does not, we send you the total with our yes. You owe nothing until you decide to pay it, and if you do not want the stay, just tell us.', 'Prices marked as sample rates are only examples. You cannot book until we have replaced them with our real prices.'] },
    { h: 'How you pay', p: ['When you pay us directly, for example by Zelle, Venmo or bank transfer, your private stay page says how. It shows this once we have said yes and you have signed the rental agreement, if your stay has one.', 'Please pay only in the way your private stay page says. If anyone sends you other payment details, do not pay. Write to us first, using the contact on this site.', 'Pressing “I have sent it” tells us to look for your payment. We mark your stay as paid once it has arrived. How to get into the home appears on your page near your arrival, once your stay is paid in full.', 'If your page offers card payment, you pay on Stripe’s secure page.'] },
    { h: 'If your plans change', p: ['You see the cancellation terms with your price, before you pay. Please read them first.', 'You can cancel a request on your stay page until we answer it. To cancel a stay that is booked, write to us.'] },
    { h: 'Staying in the home', p: ['Some stays need a rental agreement. You sign it on your stay page after we say yes, or after you pay if you paid by card straight away.', 'Please follow the house rules shown on this site, and the rules of the building. Bring no more guests than you told us about. If your group changes, ask us first.', 'If there is a damage deposit, you see the amount and how it works before you send your dates.'] },
    { h: 'Pools, beach, spa and gym', p: ['The shared pools, the beach, the spa and the gym are run by others, not by us. What is open, and any rules or charges, can change. Ask us before you travel if one of them matters to your trip.'] },
    { h: 'Reviews', p: ['If you asked for your stay here yourself, you can write about it once you have left. Please be honest, use your own words and leave out private details about other people.', 'Your review shows your first name and the month you stayed. We may answer it, but we cannot change your words. We take one down only for breaking these rules, and your stay page then says why. You can take yours down with the link we email you.'] },
    { h: 'Your private stay page', p: ['Your stay page opens with a private link and no password. Anyone who has the link can see your stay, read our messages and use the page, so share it only with your group. If you think someone else has it, write to us.'] },
    { h: 'This site', p: ['We try to keep this site correct and working, but we offer it as it is. It can have mistakes, and it can be out of reach at times. Facts about Cabo and about places run by others can change.', 'As far as the law allows, we are not responsible for losses caused by mistakes on this site, by the site being out of reach, or by places and services run by others.', 'Nothing here takes away rights the law gives you, or a responsibility the law does not let us limit.'] },
    { h: 'The law and disagreements', p: ['If something goes wrong, write to us first, so we can try to put it right together. The home is in Los Cabos, Baja California Sur, so the law of Mexico applies to these terms, and the courts there settle what we cannot. If the law where you live gives you rights that cannot be taken away, you keep them.'] },
    { h: 'Changes to these terms', p: ['We may change these terms. The date below shows when we last did. The terms shown when you sent your dates are the ones that count for that stay.'] },
  ],
};

export const PRIVACY: Words = {
  path: '/privacy', title: 'Privacy', about: 'What this site keeps about you when you ask to stay, who sees it, and how to ask us to correct or delete it.',
  lead: 'We ask for what we need to answer you and look after your stay. We do not sell your details, show ads or use analytics to follow you.',
  parts: [
    { h: 'Who we are', p: ['Cabo Private Stays is run by the owners of the home. “We” means them. They decide how your details are used, and you can write to them about it.'] },
    { h: 'What we keep, and why', list: [
      ['When you ask for dates', 'Your name, email, dates, phone number, number of guests and price, and a message if you add one. We use these to answer you, plan your stay and stop unwanted requests.'],
      ['On your stay page', 'What you tell us about your trip, such as your flight or a birthday, and the messages you and we write to each other, with when they were seen and any reactions. We use these to get ready for you.'],
      ['When you pay', 'How much was paid, and whether you told us you sent it. If you pay us directly, your bank or payment app also shows us what it normally shows the person being paid.'],
      ['If you sign a rental agreement', 'The name you signed with, your booking as it was, the words you agreed to and when you signed.'],
      ['If you write a review', 'Your first name, your words and the month you stayed. Everyone who visits the site can read these.'],
      ['If we send you an invitation', 'Your name, our note to you, any dates and price in it, and when you first opened it.'],
      ['If you send a friend our link', 'The two names you type. Anyone with that link can see them.'],
      ['If you are a travel advisor', 'Your name and agency, with the stay you ask for. If you book for a client, we also keep the client’s name.'],
      ['If someone sent you with their link', 'Which partner it was, such as a travel agent or planner, so we can pay them a commission if you stay. On their own page they see your dates, whether the stay went ahead and their share, but not your name or contact details.'],
      ['If you book through another site', 'Your dates, from that site’s calendar, and sometimes your name. We may add details we need for your stay. If we connect to that site directly, we also get your phone number, number of guests and price.'],
    ] },
    { h: 'Who sees it', p: ['The owners of the home and the people who help us run this site see your details.', 'A cleaner or local manager sees only the dates, the number of guests and their own jobs. They do not see your name, contact details, messages or what you paid.', 'Your stay page has no password. Anyone who has its private link can open it, so please share it only with your group.'] },
    { h: 'Companies that help us', p: ['These companies handle some details so the site can work. Some are in other countries, such as the United States. By sending us your details, you agree to this.'], list: [
      ['Supabase', 'Keeps our database and handles sign-in for owners and helpers. Your details are stored here.'],
      ['Cloudflare', 'Runs the site and stores its photos. Its Turnstile check tells people from bots when you send your dates. For that check it gets your internet address and some facts about your browser.'],
      ['Resend', 'Sends our emails, so it handles your email address and what each email says.'],
      ['Google', 'Only if someone signs in with Google. Guests never need to sign in. If you open a map link, you go to Google’s own site.'],
      ['Stripe', 'Only when card payment is on. It takes your card details, which we never see, and gets your email, your dates and the price.'],
      ['Anthropic', 'Only when AI help is on. It helps us run the home and draft replies to you. It can read names, dates, guest numbers, prices, messages, what you told us about your trip and our own notes on your stay. We do not send it your email or phone number from the form, but it can read one you typed in a message.'],
      ['Beds24', 'Only if we connect to booking sites directly. It passes us stays booked there, and gets the dates that are taken here.'],
    ] },
    { h: 'Other places your details can go', p: ['An owner may connect their own AI assistant, such as Claude or ChatGPT. It can read names, dates, guest numbers, prices, messages and what you told us about your trip. We leave out email addresses and phone numbers.', 'Booking sites linked to our calendar see only which dates are taken.', 'We may also have to share details when the law requires it.'] },
    { h: 'What stays in your browser', p: ['Until you close the tab, your browser remembers the dates and details you have started to fill in, any invitation you opened and, for a travel advisor, your name and agency. If we give you a stay, it also remembers that you opened the gift.', 'If you followed a partner’s link, your browser remembers which one for 30 days.', 'Owners and helpers who sign in stay signed in on that browser until they sign out, and it remembers a few choices they made there.', 'We set no cookies for ads or to follow you. Cloudflare may use what it needs for its security check.'] },
    { h: 'How long we keep it', p: ['Stays, requests, messages and signed agreements have no automatic end date. We keep them until we delete them, also when a stay is cancelled or we said no. You can ask us to delete yours.', 'We keep records of paid stays for at least five years, because tax rules can ask for them.', 'If you take your review down, it is deleted from our database. If we take one down, visitors no longer see it, but we keep it with the reason.', 'If your card is kept for a damage deposit, we remove it about two weeks after you leave, or once a question about damage is settled.', 'Photos a cleaner or owner takes to check the home are deleted after 90 days, or later if a problem has not been dealt with.', 'Emails we have already sent stay in the inboxes they reached. The companies above may keep their own records and backups for a time.'] },
    { h: 'See, correct or delete your details', p: ['Write to us to see what we have about you, correct it, ask us to delete it, or object to how we use it. We may ask you to show that the details are yours. If the law or an open payment means we must keep something, we will tell you.', 'We answer within 20 working days. This is free.'] },
    { h: 'Children', p: ['This site is for adults. We do not ask for children’s names or ages. If you tell us a child is coming, for example to ask for a crib, we use that only to get ready for your stay.'] },
    { h: 'Changes to this page', p: ['When we change how we use your details, we change this page and the date below.'] },
  ],
};
