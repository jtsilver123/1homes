import 'server-only';
import { sentAmount } from '../howtopay.ts';
import { UUID, db, env, row, siteUrl } from './db.ts';
import { asksPrice, homeOf } from '../site.ts';
import { arrived, auto, autoSubject, confirmation, confirmedSubject, cancelled, declined, partly, received } from '../messages.ts';
import { fmt, people, usd } from '../format.ts';
import { hidesContact, paysOwner, noContacts } from '../found.ts';
import { today } from '../pricing.ts';
import { letterhead, type Dress } from './letterhead.ts';
import { firstNames, fullNames, type Asked } from '../../phase2/lib/joining.ts';
import type { Advisor, Application, AutoMail, Booking, Channel, GuestStay, HomeRow, Settings } from '../types.ts';

export interface Mail extends Dress { to: string | string[]; replyTo?: string }
/** The design is never worth losing an email over: without it, the plain words still go. */
const dressed = (m: Mail) => { try { return { html: letterhead(m, siteUrl()) }; } catch (e) { console.error('Email design left out:', (e as Error).message); return {}; } };

/** Resend. Kept on an object so tests can replace it. */
export const mailer = {
  async send(m: Mail) {
    const from = env('EMAIL_FROM'), key = env('RESEND_API_KEY');
    if (!from || !key) throw new Error('Email is not set up yet.');
    // Resend refuses a request with no User-Agent, and Workers do not send one by themselves.
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'user-agent': 'direct-booking/1.0' },
      body: JSON.stringify({ from, to: m.to, subject: m.subject, text: m.text, ...dressed(m), ...(m.replyTo && { reply_to: m.replyTo }) }),
    });
    if (!r.ok) { console.error('Resend refused an email:', r.status, (await r.text()).slice(0, 300)); throw new Error('The email could not be sent.'); }
  },
};

/** Alerts must never undo or block the booking they report. */
const quietly = async (what: string, f: () => Promise<unknown>) => { try { await f(); } catch (e) { console.error(`${what} email not sent:`, (e as Error).message); } };
const site = async (id: string) => { const h = await row<HomeRow>('homes', id); if (!h) throw new Error('That home was not found.'); return { settings: h.data, home: homeOf(h.data) }; };
const booking = (id: string) => row<Booking>('bookings', id);
/** Marks a guest we found who has not paid yet. Neither side gets the other's address until they have; they write to each other through us. */
export const marked = (b: Booking, s: Settings): Booking => ({ ...b, hidden: hidesContact(b, s.payOnline, today()) });
const back = (b: Booking, s: Settings) => !b.hidden && s.contactEmail ? { replyTo: s.contactEmail } : {};
const dates = (b: Booking) => `${fmt(b.checkin)} to ${fmt(b.checkout, { month: 'short', day: 'numeric', year: 'numeric' })}`;
/** What a stay email shows at a glance, for either side. */
const glance = (b: Booking, ...more: [string, string][]): [string, string][] => { const day = (d: string) => fmt(d, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); return [['Arrive', day(b.checkin)], ['Leave', day(b.checkout)], ...(b.guests ? [['Guests', String(b.guests)] as [string, string]] : []), ...more]; };
const cover = (h: { photos: { src: string }[] }) => { const src = h.photos[0]?.src; return src ? { photo: src.startsWith('/') ? siteUrl() + src : src } : {}; };
/** The guest's own page. Whoever has the link can open it. */
export const stayUrl = (key: string) => `${siteUrl()}/stay/${key}`;
/** Notes which invitation brought someone here. Never worth failing a request over. */
export const viaInvite = (key: unknown, what: { p_booking?: string; p_application?: string }) => key ? quietly('Invitation', () => db('rpc/use_invite', 'POST', { p_key: key, ...what })) : undefined;
/** The guest came through the owner's own link to their home, so we take no fee. */
export const viaOwner = (sent: unknown, id: string) => sent === true ? quietly('Owner link', () => db('rpc/sent_by_owner', 'POST', { p_booking: id })) : undefined;
/** Notes the travel advisor who sent this stay, and fixes their commission. */
export const viaAdvisor = (a: unknown, id: string) => { const x = a as Partial<Advisor> | undefined; return x?.name ? quietly('Travel advisor', () => db('rpc/by_advisor', 'POST', { p_booking: id, p_name: String(x.name), p_agency: String(x.agency ?? '') })) : undefined; };
/** They came through a partner's link: that partner's share is fixed, and the guest counts as the owner's own. */
export const viaPartner = (key: unknown, id: string) => UUID.test(String(key)) ? quietly('Partner link', () => db('rpc/via_partner', 'POST', { p_booking: id, p_key: key })) : undefined;
const admin = () => `${siteUrl()}/admin`;

/** Tells a home's owners and us, naming the home. */
async function owners(home: string, subject: string, text: string, replyTo?: string, stay = '', facts?: Dress['facts']) {
  const [to, { home: { name } }] = await Promise.all([db<string[]>('rpc/owner_emails', 'POST', { p_home: home }), site(home)]);
  if (!to?.length) throw new Error('No owner has an email address.');
  await mailer.send({ to, subject: `${name}: ${subject}`, title: subject[0].toUpperCase() + subject.slice(1), facts, text: `${text}\n\n${admin()}${stay && `?home=${home}&stay=${stay}`}`, ...(replyTo && { replyTo }) });
}

/** Their weekly prices moved, because they asked us to keep them a set % below the building. */
export const pricesMoved = (home: string, lines: string[], under: number, place: string) => quietly('Prices moved', () => owners(home, 'your prices moved', `You asked us to keep your prices ${under}% below ${place}. We looked this week, and changed:\n\n${lines.join('\n')}\n\nStays already booked or asked for keep their price. You can change or stop this under Dates & prices, then Prices:`));

/** A guest asked for dates: tell the owners, and tell the guest it arrived. */
export async function requested(id: string) {
  await quietly('New request', async () => {
    const found = await booking(id);
    if (!found) return;
    const { settings, home } = await site(found.home), b = marked(found, settings), plain = b.hidden ? noContacts : (t: string) => t;
    const by = b.partner ? (await db<{ name: string }[]>(`partners?key=eq.${b.partner}&select=name`, 'GET').catch(() => []))[0]?.name : '';
    await quietly('Owner', () => owners(b.home, `New request: ${dates(b)}`, `${plain(b.name)} would like ${dates(b)}, ${people(b.guests)}, ${asksPrice(settings) ? `by your rates ${usd(Number(b.total))}` : usd(Number(b.total))}${b.no_refund ? ', non-refundable' : ''}.${asksPrice(settings) ? ' They have not seen a price. You set it when you say yes.' : ''}${b.hidden ? `\nTheir email and phone appear in your admin once ${settings.payOnline ? 'they have paid' : 'you say yes'}. Until then you can write to them from their stay there.` : `\nEmail: ${b.email}${b.phone ? `\nPhone: ${b.phone}` : ''}`}${b.advisor?.name ? `\nBooked by a travel advisor: ${b.advisor.name}, ${b.advisor.agency}` : ''}${by ? `\nCame through ${by}, your partner. Their share is ${Number(b.partner_pct)}% of the nights.` : ''}${b.message ? `\n\n“${plain(b.message)}”` : ''}\n\nApprove or decline:`, b.hidden ? undefined : b.email, b.id, glance(b)));
    if (settings.contactEmail) await mailer.send({ to: b.email, subject: `We have your request for ${home.name}`, title: 'We have your request', facts: glance(b), ...cover(home), text: received(b, home.name, stayUrl(b.guest_key), asksPrice(settings)), ...back(b, settings) });
  });
}

/** Emails a guest that their stay is confirmed, or that the owners cannot take it. Throws a message the owner can act on. */
export async function confirmed(id: string) {
  const found = await booking(id);
  if (!found || !['confirmed', 'declined', 'cancelled'].includes(found.status) || !found.email) throw new Error('Only a stay that was answered, with an email address, can be emailed.');
  const { settings, home } = await site(found.home), direct = paysOwner(found, settings.payOnline), first = asksPrice(settings) && !found.typed && !Number(found.paid), /* the first price they see */ b = { ...marked(found, settings), sent: direct };
  const due = b.channel ? 0 : Number(b.total) - Number(b.paid);
  if (!settings.contactEmail) throw new Error('Add a contact email under Booking rules first, so guests can reply.');
  if (b.status === 'declined') { await mailer.send({ to: b.email, subject: `Your request for ${home.name}`, title: 'About your request', text: declined(b, home.name, stayUrl(b.guest_key)), ...back(b, settings) }); return; }
  if (b.status === 'cancelled') { await mailer.send({ to: b.email, subject: `Your stay at ${home.name} is cancelled`, title: 'Your stay is cancelled', text: cancelled(b, home.name, stayUrl(b.guest_key)), ...back(b, settings) }); return; }
  await mailer.send({ to: b.email, subject: confirmedSubject(home.name, due, first), title: due > 0 ? first ? 'Good news: your dates are held' : 'It’s a yes' : 'Your stay is confirmed', facts: glance(b, ...due > 0 ? [[first ? 'Your price' : 'To pay', usd(due)] as [string, string], ...(b.pay_by ? [['Pay by', fmt(b.pay_by, { weekday: 'short', month: 'short', day: 'numeric' })] as [string, string]] : [])] : []), ...cover(home), text: confirmation(b, home.name, home.arrival, stayUrl(b.guest_key), direct ? !!(await db<{ pay: string }[]>(`guides?home=eq.${b.home}&select=pay`, 'GET').catch(() => []))?.[0]?.pay : !!settings.payOnline, first), ...back(b, settings) });
}

/** Photos or a note about the home, for its owners. The photos stay in the admin. An owner who writes that all is well is not emailed their own words. */
export async function checked(id: string) {
  await quietly('Home check', async () => {
    const [c] = await db<{ home: string; email: string; note: string; wrong: boolean; check_photos: { id: string }[] }[]>(`checks?id=eq.${id}&select=home,email,note,wrong,check_photos(id)&check_photos.ready=is.true`, 'GET') ?? [];
    if (!c) return;
    if (!c.wrong && (await db<string[]>('rpc/owner_emails', 'POST', { p_home: c.home }))?.some(e => e.toLowerCase() === c.email.toLowerCase())) return;
    const n = c.check_photos.length, pics = n ? `${n} ${n === 1 ? 'photo' : 'photos'}` : '';
    await owners(c.home, c.wrong ? 'something needs a look' : 'your home was checked', `${c.email} ${c.wrong ? 'says something is wrong at the home' : 'checked the home and did not flag a problem'}.${c.note ? `\n\n“${c.note}”` : ''}\n\n${pics ? `Sign in to see ${pics}:` : 'Sign in to see it:'}`);
  });
}

const done = (table: string, id: string) => db(`${table}?${table === 'links' ? 'home' : 'id'}=eq.${id}`, 'PATCH', { alerted_at: new Date().toISOString() });

/** Stripe can report one payment several times; alerted_at keeps it to one email. */
export async function paid(id: string) {
  await quietly('Payment', async () => {
    const b = await booking(id);
    if (!b || b.alerted_at || b.status !== 'confirmed') return;
    await quietly('Owner', () => owners(b.home, `Booked and paid: ${dates(b)}`, `${b.name} paid ${usd(Number(b.paid))} for ${dates(b)}, ${people(b.guests)}. The dates are closed to everyone else.${b.email ? `\n\nTheir email: ${b.email}${b.phone ? `\nTheir phone: ${b.phone}` : ''}` : ''}`, b.email));
    await done('bookings', id);
    await confirmed(id);
  });
}

/** Money we did not expect: a second payment for one stay, or one for a stay we no longer have. Someone has to send it back. */
export async function stray(id: string, amount: number, twice: boolean) {
  await quietly('Unexpected payment', async () => {
    const b = twice ? await booking(id) : null, to = await db<string[]>('rpc/team_emails', 'POST', {});
    if (to?.length) await mailer.send({ to, subject: `Please refund ${usd(amount)}`, text: `${b ? `${b.name} paid twice for ${dates(b)}. The second payment was ${usd(amount)}.` : `A guest paid ${usd(amount)} for a stay that is no longer here.`}\n\nRefund it in Stripe. The reference there is ${id}.\n\n${admin()}` });
  });
}

/** Two stays on the same dates: the one alert that cannot wait. */
export async function clashes() {
  let list: Booking[] = [];
  await quietly('Double bookings', async () => { list = await db<Booking[]>('bookings?status=eq.conflict&alerted_at=is.null&select=*', 'GET') ?? []; });
  // One at a time, so an address that fails never holds up another home's alert.
  for (const b of list) await quietly('Double booking', async () => {
    const met = await db<Booking[]>(`bookings?home=eq.${b.home}&status=in.(confirmed,blocked)&checkin=lt.${b.checkout}&checkout=gt.${b.checkin}&select=id`, 'GET');
    if (!met?.length && Number(b.card_paid) > 0) await owners(b.home, `Paid after it was cancelled: ${dates(b)}`, `${b.name || 'A guest'} paid ${usd(Number(b.card_paid))} for ${dates(b)}, but that stay had already been cancelled. Please refund them, or sign in to let them stay:`);
    else await owners(b.home, `Double booked: ${dates(b)}`, `${b.name || 'A guest'} has ${dates(b)}, which overlaps another stay.${Number(b.paid) > 0 ? ` They paid ${usd(Number(b.paid))}.` : ''} Only one can stay. Sign in to sort it out:`);
    await done('bookings', b.id);
  });
}

/** A calendar that has been unreadable for hours, so new bookings there are not reaching us. */
export async function calendarDown(c: Pick<Channel, 'id' | 'home' | 'name'>, error: string, table = 'channels') {
  await quietly('Calendar', async () => {
    await owners(c.home, `${c.name} ${table === 'links' ? 'need a look' : 'calendar needs a look'}`, `${table === 'links' ? `The direct connection to ${c.name} is not working` : `We have not been able to read the ${c.name} calendar for over 3 hours`}, so two guests could book the same nights.\n\nReason: ${error}\n\nSign in, choose Set up, then Settings, then Airbnb, Vrbo and other sites${table === 'links' ? '' : ', and check the link'}:`);
    await done(table, c.id);
  });
}

/** Tells someone they can now run a home here. False when it could not be sent. */
export async function invited(home: string, email: string) {
  try {
    const { home: { name } } = await site(home);
    await mailer.send({ to: email, subject: `You can now manage ${name}`, text: `Hello,\n\nYou have been added as an owner of ${name}. Sign in with this email address, using Google or a link we send you:\n\n${admin()}\n\nIf you were not expecting this, you can ignore it.` });
    return true;
  } catch (e) { console.error('Invitation not sent:', (e as Error).message); return false; }
}

/** Tells a cleaner or local manager where their jobs are. False when it could not be sent. */
export async function helping(home: string, email: string) {
  try {
    const { home: { name } } = await site(home);
    await mailer.send({ to: email, subject: `Your jobs at ${name}`, text: `Hello,\n\nThe owner of ${name} has added you to their list. You can see when people arrive and leave, and tick off your jobs, here:\n\n${siteUrl()}/jobs\n\nSign in with this email address, using Google or a link we send you. There is no password.\n\nIf you were not expecting this, you can ignore it.` });
    return true;
  } catch (e) { console.error('Helper not emailed:', (e as Error).message); return false; }
}

/** Sends a guest exactly what the owner approved. The answer belongs on their page, where both sides see it. */
export async function letter(guest: Booking, text: string) {
  const { settings, home } = await site(guest.home), b = marked(guest, settings);
  if (!settings.contactEmail) throw new Error('Add a contact email under Booking rules first, so guests can reply.');
  const page = stayUrl(b.guest_key), agent = !!b.advisor?.name && !b.hidden; // what we write to an advisor is not on the page they may share
  await mailer.send({ to: b.email, subject: `Your stay at ${home.name}`, title: text.includes(page) && /^Thank you\. (Your payment|We have your) /m.test(text) ? 'Your payment arrived' : 'A message about your stay', text: agent || text.includes(page) ? text : `${text}\n\nTo answer, write on your private page. All our messages are there:\n${page}#write`, ...back(b, settings) });
}

/** A direct payment was marked as arrived by the helper or an owner's assistant. */
export async function moneyCame(id: string, amount: number) {
  const b = await booking(id);
  if (!b) throw new Error('No stay');
  const left = Number(b.total) - Number(b.paid), page = stayUrl(b.guest_key);
  await letter(b, left > 0 ? partly(b, amount, left, page) : arrived(b, amount, page));
}

/** An email the owner wrote once and turned on. What is still to pay or sign is added, and never a door code. */
export async function automatic(m: { booking: string; kind: AutoMail['kind']; body: string }) {
  const found = await booking(m.booking);
  if (!found?.email || found.status !== 'confirmed') return;
  const { settings, home } = await site(found.home), b = marked(found, settings), s = await db<GuestStay | null>('rpc/guest_stay', 'POST', { p_key: b.guest_key });
  const left = m.kind === 'arrival' && s?.locked ? 'One thing first: how to get in appears on your page once everything there is done. Please open it and finish what it asks.' : '';
  await mailer.send({ to: b.email, subject: autoSubject(m.kind, home.name), title: m.kind === 'arrival' ? 'See you soon' : 'Before you leave', ...(m.kind === 'arrival' && { facts: glance(b), ...cover(home) }), text: auto(m.kind, b, home.name, m.body, stayUrl(b.guest_key), home.arrival, left), ...back(b, settings) });
}

/** `wait` and `still`: a request nobody has answered. `late`: the day to pay by has passed. Owners only; a guest hears nothing by itself. */
export type Nudge = 'wait' | 'still' | 'late';
export async function nudge(id: string, kind: Nudge) {
  const found = await booking(id);
  if (!found || found.status !== (kind === 'late' ? 'confirmed' : 'request')) return;
  const { settings } = await site(found.home), b = marked(found, settings), first = (b.hidden ? noContacts(b.name) : b.name).split(' ')[0] || 'A guest', left = usd(Number(b.total) - Number(b.paid));
  if (kind === 'late') return owners(b.home, `${first} has not paid yet`, `${first} was asked to pay ${left} by ${fmt(b.pay_by!, { month: 'long', day: 'numeric' })}, for ${dates(b)}. It is not marked as arrived.\n\nIf the money is in your bank or app, press “It has arrived” on Today. If not, open the stay and write to them. We do not cancel anything by ourselves, so the dates stay held until you decide.`);
  await owners(b.home, `${first} is ${kind === 'still' ? 'still ' : ''}waiting for your answer`, `${first} asked for ${dates(b)}, ${people(b.guests)}, ${usd(Number(b.total))}. ${kind === 'still' ? 'This is our last reminder. ' : ''}The dates are not held until you say yes.\n\nApprove or decline:`, undefined, b.id, glance(b));
}

/** A guest wrote from their stay page: to the owners, or to us alone when someone asked them to pay another way. */
export async function guestWrote(id: string, text: string, team: boolean) {
  await quietly('Guest message', async () => {
    const found = await booking(id);
    if (!found) return;
    const { settings, home } = await site(found.home), b = marked(found, settings), who = b.name || 'A guest';
    const amount = sentAmount(text), first = (b.hidden ? noContacts(who) : who).split(' ')[0];
    if (!team && amount) return owners(b.home, `${first} says they sent ${amount}`, `For ${dates(b)}. Please look in your bank or the app itself, not only at an email or a picture.\n\nIf it is there, open Today and press “It has arrived”. If it is not there yet, there is nothing to do.`);
    if (!team) return owners(b.home, `${b.hidden ? noContacts(who) : who} wrote to you`, `${b.hidden ? noContacts(who) : who}, ${dates(b)}:\n\n“${text}”\n\nTo answer, open their stay here:`, b.hidden ? undefined : b.email, b.id);
    const to = await db<string[]>('rpc/team_emails', 'POST', {});
    if (to?.length) await mailer.send({ to, subject: `A guest at ${home.name} needs us`, text: `${who}, ${dates(b)}, wrote to our team. The owners have not seen this.\n\n“${text}”\n\n${admin()}`, ...(b.email && { replyTo: b.email }) });
  });
}

interface Asking { asked: number; why: string; taken: number | null; answer: string }
/** An owner asks for part of a damage deposit: the guest and our team hear why, before anything is charged. */
export async function askedDeposit(id: string) {
  try {
    const b = await booking(id), [d] = await db<Asking[]>(`deposits?booking=eq.${id}&select=asked,why,taken,answer`, 'GET');
    if (!b || !d?.asked) return false;
    const { settings, home } = await site(b.home), team = await db<string[]>('rpc/team_emails', 'POST', {});
    if (team?.length) await quietly('Deposit', () => mailer.send({ to: team, subject: `Damage at ${home.name}: ${usd(Number(d.asked))} asked`, text: `The owners of ${home.name} ask for ${usd(Number(d.asked))} of the ${usd(Number(b.deposit))} deposit for ${b.name}, ${dates(b)}.\n\n“${d.why}”\n\nThe guest has been told and asked to answer. Give them a few days, then open the stay to charge the card or say no:\n${admin()}` }));
    if (b.email) await mailer.send({ to: b.email, subject: `About your stay at ${home.name}`, text: `Hello,\n\nThe owners of ${home.name} have told us about damage during your stay and ask for ${usd(Number(d.asked))} of your damage deposit. They wrote:\n\n“${d.why}”\n\nNothing has been charged. Our team looks at it first. If you see it differently, please reply within 3 days.\n\n${stayUrl(b.guest_key)}`, replyTo: team?.[0] ?? settings.contactEmail });
    return !!b.email;
  } catch (e) { console.error('Deposit email not sent:', (e as Error).message); return false; }
}
/** What we decided, to the guest and the owners. */
export async function closedDeposit(id: string) {
  try {
    const b = await booking(id), [d] = await db<Asking[]>(`deposits?booking=eq.${id}&select=asked,why,taken,answer`, 'GET');
    if (!b || d?.taken == null) return false;
    const { settings, home } = await site(b.home), took = Number(d.taken), what = took ? `${usd(took)} was charged to the card kept for damage` : 'Nothing was charged';
    await quietly('Deposit', () => owners(b.home, 'about the damage you told us of', `${b.name}, ${dates(b)}. ${what}.\n\n“${d.answer}”${took ? '\n\nWe will send it on to you.' : ''}`));
    if (b.email) await mailer.send({ to: b.email, subject: `About your stay at ${home.name}`, text: `Hello,\n\nWe have looked at what the owners of ${home.name} told us. ${what}.\n\n“${d.answer}”\n\n${took ? 'Your card is no longer kept.' : 'Your card is no longer kept, and there is nothing more for you to do.'}`, ...(settings.contactEmail && { replyTo: settings.contactEmail }) });
    return !!b.email;
  } catch (e) { console.error('Deposit email not sent:', (e as Error).message); return false; }
}

/** An owner asked to join. The site keeps their details even if this email fails. */
export async function applied(a: Partial<Application>) {
  await quietly('Owner application', async () => {
    const to = await db<string[]>('rpc/team_emails', 'POST', {});
    if (to?.length) await mailer.send({ to, replyTo: a.email, subject: `An owner would like to join: ${a.name}`, text: `${a.name} (${a.email}) would like to ${{ rent: 'list a home', community: 'join the community', both: 'list a home and join the community' }[a.wants!]}.\nWhere: ${a.place || 'not given'}${a.note ? `\n\n“${a.note}”` : ''}\n\n${admin()}` });
  });
}

/** A guest wrote about their stay. The guest alone gets the link that takes it down, since owners can open the stay page too. */
export async function reviewed(id: string, first: string, words: string, key: string) {
  await quietly('Review', async () => {
    const b = await booking(id);
    if (!b) return;
    await quietly('Owner', () => owners(b.home, `${first} wrote about their stay`, `“${words}”\n\n${first} stayed ${dates(b)}. This is on your page now. To answer it, sign in, choose Bookings, then What guests said:`));
    const { settings, home } = await site(b.home);
    if (b.email) await mailer.send({ to: b.email, subject: `Thank you for writing about ${home.name}`, text: `Hello,\n\nYour words are on the home’s page now:\n\n“${words}”\n\nTo take them down, or if you did not write this, open this link. It is only for you, so please do not share it:\n${stayUrl(b.guest_key)}?mine=${key}`, ...(settings.contactEmail && { replyTo: settings.contactEmail }) });
  });
}

const askedFor = async (id: string) => (await db<Asked[]>(`applications?id=eq.${id}&select=*`, 'GET'))[0];
/** An owner finished their application. The unit and the documents stay in the admin. */
export async function askedToJoin(id: string) {
  await quietly('Application', async () => {
    const [to, a] = await Promise.all([db<string[]>('rpc/team_emails', 'POST', {}), askedFor(id)]);
    if (to?.length && a) await mailer.send({ to, replyTo: a.email, subject: `An owner has applied: ${fullNames(a)}`, text: `${fullNames(a)} would like to ${{ rent: 'list a home', community: 'join the community', both: 'list a home and join the community', '': 'join' }[a.wants]}.${a.invited_by ? `\nInvited by ${a.invited_by}` : ''}\n\nTheir details and documents are in the admin:\n${admin()}` });
  });
}
/** Tells an owner what we decided. False when it could not be sent; their page shows it either way. */
export async function answered(id: string) {
  try {
    const a = await askedFor(id), at = `${siteUrl()}/join`, said = a.reply ? `\n\n“${a.reply}”` : '';
    const [subject, text] = a.status === 'approved' ? [`Welcome, ${firstNames(a)}`, `You are now a member.${said}\n\nSign in with this email address to come in:\n${at}\n\nGuests do not see your home unless you choose to list it and we have looked at it together. We have finished with your documents and they are being deleted.`]
      : a.status === 'more' ? ['One more thing for your application', `Thank you for your application. We need a little more from you:${said}\n\nEverything you have told us is saved:\n${at}`]
      : ['Your application', `Thank you for telling us about your home. We are not able to welcome it at the moment.${said}\n\nYour documents are being deleted. You can read this again here:\n${at}`];
    await mailer.send({ to: a.email, subject, text: `Hello ${firstNames(a)},\n\n${text}` });
    return true;
  } catch (e) { console.error('Answer not sent:', (e as Error).message); return false; }
}
