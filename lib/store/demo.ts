import { OPEN } from '../phase.ts';
import { hidesContact, paysOwner, noContacts, whoseGuest } from '../found.ts';
import { shrink } from '../image.ts';
import { add, overlaps, quote, today, yearOf } from '../pricing.ts';
import { fmt } from '../format.ts';
import { ourFee } from '../money.ts';
import { NO_REFUND, SAMPLE, asksPrice, hasTerms, homeOf, publicSettings } from '../site.ts';
import type { Link, AutoMail, StayTerms, Application, Check, Cost, Official, Gift, Review, Guide, Helper, Letter, Invite, Booking, Channel, Credit, Done, HomeRow, Owner, Partner, Payout, SiteData, Status, Task } from '../types.ts';
import type { RateRule } from '../advice.ts';
import { agreed, filled } from '../agreement.ts';
import { EMPTY_GUIDE, invited } from '../invite.ts';
import { COUNTS, PIECES, type Draft } from '../draft.ts';
import type { Connected } from '../assistants.ts';
import type { Store } from './index.ts';

/** Writing to guests and booking the cleaner start as the owner's jobs, as in the database. */
const OWNERS = /^(send|book|thank)/i, HELPER = 'cleaner@example.com';
interface Data { rules?: Record<string, RateRule>; official?: Official[]; agreed?: boolean; links?: Link[]; mails?: (AutoMail & { home: string })[]; kept?: Record<string, StayTerms>; checks: Check[]; reviews: Review[]; costs: Cost[]; helpers: Helper[]; letters: (Letter & { booking: string })[]; assistants?: Connected[]; homes: HomeRow[]; owners: Owner[]; payouts: Payout[]; applications: Application[]; guides: Record<string, Guide>; invites: Invite[]; partners?: Partner[]; channels: Channel[]; bookings: Booking[]; tasks: Task[]; done: Done[]; hushed: { home: string; key: string; until: string }[]; credits: Credit[]; terms: number | null }
const KEY = OPEN ? 'homes-demo-10' : 'homes-demo-12-ours';
let mem: Data | undefined;

/** Who is looking at the preview: us, an owner who is not a Superadmin, or nobody signed in. */
const YOU = 'you@example.com', AS = 'homes-demo-as';
let as: string | undefined;
/** Who signed out last here, so signing in again is the same person. */
const last = () => { try { const w = localStorage.getItem(`${AS}-last`) ?? 'team'; return w === 'helper' ? 'team' : w; } catch { return 'team'; } };
export const looking = () => { if (!as) { try { as = localStorage.getItem(AS) ?? undefined; } catch {} } return as ?? 'team'; };
export const look = (who: string) => { as = who; try { localStorage.setItem(AS, who); } catch {} if (typeof window !== 'undefined') dispatchEvent(new Event(AS)); };
const uid = () => crypto.randomUUID?.() ?? 'x' + Math.random().toString(36).slice(2) + Date.now();
const taken = (s: Status) => s === 'hold' || s === 'confirmed' || s === 'blocked';

/** Made-up photos of a visit, reviews and costs. The words say so. */
function extras(): Pick<Data, 'checks' | 'reviews' | 'costs'> {
  const ago = (n: number) => add(today(), -n), at = (n: number) => `${ago(n)}T18:00:00.000Z`, year = today().slice(0, 4);
  return {
    checks: [{ id: 'ck1', home: 'h1', by: HELPER, me: false, note: 'Sample: all fine after the last guests. The terrace plants are watered.', wrong: false, at: at(4), settled: false, photos: ['/home/living-hd.webp', '/home/terrace-hd.webp', '/home/kitchen-hd.webp'] }],
    reviews: [
      { id: 'rv1', booking: 'past1', home: 'h1', first: 'Sample guest', stayed: ago(70), words: 'This is a sample review. A real one is written by a guest who booked here and has stayed.', reply: 'And this is where the owner can answer.', created_at: at(60), reported_at: null, reported_why: '', removed_at: null, removed_why: '' },
      { id: 'rv2', booking: 'past2', home: 'h1', first: 'Another sample', stayed: ago(130), words: 'Also a sample. We show the first name, the month and the guest’s own words, and nothing else about them.', reply: '', created_at: at(120), reported_at: null, reported_why: '', removed_at: null, removed_why: '' },
    ],
    costs: [{ id: 'co1', home: 'h1', paid_on: `${year}-01-01`, kind: 'Building fees', what: 'Sample: January', amount: 900 }, { id: 'co2', home: 'h1', paid_on: ago(4) < `${year}-01-01` ? `${year}-01-01` : ago(4), kind: 'Cleaning', what: 'Sample', amount: 180 }],
  };
}

const SIGNED = 'Sample agreement\n\nThis text is made up, to show how signing works. An owner writes the real one with a lawyer.\n\n1. The home is rented for the dates and number of guests on your booking.\n2. Please look after the home and follow the house rules.\n3. Tell the owners about any damage straight away. The damage deposit may be used to put it right, and you are told why first.\n4. If you cancel, the terms you saw when you booked apply.';
const NONE: StayTerms = { signed: null, mailed: [], deposit: null }, card = () => ({ saved_at: new Date().toISOString(), dropped_at: null, asked: null, why: '', asked_at: null, taken: null, answer: '', answered_at: null });
/** What the database fixes when someone books. */
const fixed = (h: HomeRow | undefined, b: Pick<Booking, 'channel' | 'status' | 'gift'>) => b.channel || b.status === 'blocked' ? {} : { needs_sign: !!agreed(h?.data ?? {} as HomeRow['data']), deposit: b.gift?.from ? 0 : h?.data.deposit ?? 0 };
const kept = (id: string) => (load().kept ??= {})[id] ??= structuredClone(NONE);
function seed(): Data {
  const S = { ...structuredClone(SAMPLE), payOnline: OPEN, advisorPct: 10, notice: 2, payDays: 7, deposit: 2000, agreement: { live: true, text: SIGNED }, ...!OPEN && { ours: true } }, day = (n: number) => add(today(), n);
  const home = (id: string, slug: string, data: HomeRow['data'], payouts_on: boolean, status: HomeRow['status'] = 'live'): HomeRow => ({ id, slug, status, data, direct_pct: OPEN ? 10 : 0, stripe_account: null, payouts_on, created_at: id });
  const homes = [home('h1', 'cabo-private-stays', S, true), home('h2', 'sample-hacienda', { ...S, baseRate: 4200, cleaningFee: 600, minNights: 4, maxGuests: 10, seasons: [], home: { property: 'hacienda',
    name: 'Sample Hacienda', area: 'Cabo San Lucas', headline: 'A sample home, to show the Hacienda side', tagline: 'Not a real place. It is here so you can see how a Hacienda home will feel.',
    intro: 'Every detail here is made up. The first real Hacienda home brings its own photos and words.', bedrooms: 5, bedCount: 5, bathrooms: 5.5, beds: 'Five king bedrooms.', arrival: 'Check in from 4 pm, check out by 11 am.', photos: [],
  } }, false)];
  const rows: [string, Channel['kind'], number | null, boolean, string][] = [
    ['Airbnb', 'calendar', 16, true, 'Widest reach. The 16% is the Mexico host fee.'],
    ['Vrbo', 'calendar', 12, true, 'Families and groups. Guests also pay Vrbo a service fee.'],
    ['Booking.com', 'calendar', 15, false, 'International guests. Around 15%; your agreement sets the exact rate.'],
    ['Plum Guide', 'calendar', 16.5, false, 'Vetted, design-led homes. Also a one-time $400 onboarding fee.'],
    ['Google', 'manual', 0, false, 'Free listings in Search and Maps, only through an approved booking partner.'],
    ['Marriott Homes & Villas', 'manual', 15, false, 'Premium guests. Only through an approved management company.'],
    ['1 Homes', 'calendar', null, true, 'Add the fee from your rental agreement.'],
  ];
  const channels = rows.map(([name, kind, fee, live, note], i): Channel => ({ id: 'c' + i, home: 'h1', name, kind, fee, live, note, listing_url: '', import_url: '', export_key: 'sample-key-' + i, last_sync: null, last_error: '', sort: i }));
  channels.push(...channels.slice(0, 3).map((c): Channel => ({ ...c, id: 'd' + c.id, home: 'h2', live: c.id === 'c0', export_key: 'sample-key-d' + c.id })));
  const free = { ...S, minNights: 1, seasons: S.seasons.map(s => ({ ...s, minNights: 1 })) };
  const b = (status: Status, a: number, n: number, name: string, channel: string | null, paid: boolean, message = '', at = 'h1'): Booking => {
    const total = status === 'blocked' ? 0 : quote(free, day(a), day(a + n), 4, day(-30)).total ?? 0;
    const card = paid && !channel && OPEN ? total : 0;
    return { id: uid(), home: at, status, checkin: day(a), checkout: day(a + n), guests: 4, name, email: status === 'blocked' ? '' : name.split(' ')[0].toLowerCase() + '@example.com', phone: '', message, notes: '', total, paid: paid ? total : 0, channel, fee_pct: channels.find(c => c.id === channel)?.fee ?? 0, our_pct: channel || status === 'blocked' || !OPEN ? 0 : 10, card_paid: card, created_at: new Date().toISOString(), guest_key: channel || status === 'blocked' ? uid() : `sample-${name.split(' ')[0].toLowerCase()}`, ...fixed(homes.find(h => h.id === at), { channel, status }), trip: name === 'Dana Whitlock' ? { arriving: 'AA 1385, lands 1:40 pm', occasion: 'Our tenth anniversary', wishes: 'A quiet table for two on the first night would be lovely.' } : {} };
  };
  const jobs: [string, Task['anchor'], number][] = [
    ['Send arrival details to the guest', 'checkin', -7], ['Book the cleaner for departure day', 'checkin', -7], ['Check the home, pool and air conditioning', 'checkin', -1], ['Stock water, coffee and toiletries', 'checkin', -1],
    ['Clean the home and change the linens', 'checkout', 0], ['Check for damage and lost items', 'checkout', 0], ['Thank the guest and ask for a review', 'checkout', 1],
  ];
  const tasks = ['h1', 'h2'].flatMap(at => jobs.map(([name, anchor, days], i): Task => ({ id: (at === 'h1' ? 't' : 'u') + i, home: at, name, anchor, days, sort: i, helper: !OWNERS.test(name) })));
  const sent = (x: Booking, name: string, agency: string): Booking => ({ ...x, advisor: { name, agency }, advisor_fee: Math.round((x.total - S.cleaningFee) * 10) / 100 });
  // A guest we found, whom the owner later typed in as their own.
  const noah: Booking = { ...b('declined', 90, 4, 'Noah Bell', null, false), created_at: `${day(-40)}T18:00:00.000Z` }, back: Booking = { ...b('confirmed', 96, 4, 'Noah Bell', null, false), typed: true };
  back.claim = whoseGuest(back, [noah], today());
  const here = b('confirmed', -3, 5, 'Airbnb guest', 'c0', true);
  return { homes, owners: [{ home: 'h1', email: 'you@example.com', main: true }, { home: 'h1', email: 'partner@example.com', main: false }, { home: 'h2', email: 'second@example.com', main: true }], helpers: [{ home: 'h1', email: HELPER }], ...extras(), letters: [], payouts: [], applications: [], invites: [], hushed: [], terms: 1000, credits: [{ id: 'cr1', home: 'h1', amount: 1000, name: 'Sample owner', booking: null, earned_at: new Date().toISOString(), created_at: new Date().toISOString() }],
    guides: { h1: { address: 'Sample address, Médano Beach, Cabo San Lucas', pay: !OPEN ? 'Zelle, from a US bank\nSend to: sample@example.com\nName it shows: Sam Sample\n\nVenmo, in the US\nSend to: @sample-only\nName it shows: Sam Sample' : 'Bank transfer or wire\nName on the account: Sam and Alex Sample\nBank: Sample Bank\nAccount number: 000 sample\nRouting or transit number: 000 sample', entry: 'Sample: ask for the owners’ guest at the front desk. They have your names and a key.', wifi: 'Network: sample. Password: sample.', help: 'Sample name, +52 000 000 0000, any hour', tips: 'Coffee is in the drawer under the machine.\nThe terrace is best just before sunset.\nWater taxis leave from the beach in front.' } }, channels, tasks, done: ['t0', 't1', 't2', 't3'].map(task => ({ booking: here.id, task })), bookings: [
    here, b('confirmed', -10, 6, 'Maya Lindqvist', null, true), b('confirmed', 4, 3, 'Airbnb guest', 'dc0', true, '', 'h2'), b('request', 20, 4, 'Jo Marsh', null, false, 'Is there parking?', 'h2'),
    b('confirmed', 2, 5, 'Vrbo guest', 'c1', true),
    sent(b('confirmed', -18, 5, 'Lena Hart', null, true), 'Ana Reyes', 'Sample Travel'),
    b('confirmed', 9, 6, 'Dana Whitlock', null, true), b('confirmed', 19, 7, 'Airbnb guest', 'c0', true), b('blocked', 31, 5, 'Owner stay', null, false),
    b('confirmed', 44, 8, 'Vrbo guest', 'c1', true), b('request', 58, 7, 'Priya Raman', null, false, 'Two couples and a toddler. Is there a crib?'), sent(b('request', 62, 6, 'Tom Okafor', null, false), 'Ana Reyes', 'Sample Travel'),
    noah, back,
    { ...b('confirmed', 74, 5, 'Elena Cruz', null, false), sent: true, our_pct: 0, guest_key: 'sample-elena' }, { ...b('confirmed', 82, 4, 'Grace Lin', null, false), total: 0, gift: { from: 'Sam and Alex', note: 'Happy fortieth. Bring a swimsuit and nothing else.' } },
  ] };
}

/** Phase 1: only our own home, with no fee to work out. */
const alone = (d: Data): Data => {
  const here = <T extends { home: string }>(l: T[]) => l.filter(x => x.home === 'h1');
  return { ...d, homes: d.homes.slice(0, 1), owners: here(d.owners), channels: here(d.channels), tasks: here(d.tasks), bookings: here(d.bookings).map(b => ({ ...b, claim: null })), credits: [], terms: null };
};
const load = (): Data => {
  if (!mem) { try { mem = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? undefined; } catch {} }
  if (!mem) { mem = OPEN ? seed() : alone(seed()); save(); }
  // Sample guests who booked and paid have signed and left a card.
  mem.kept ??= Object.fromEntries(mem.bookings.filter(b => b.status === 'confirmed' && b.needs_sign && (b.card_paid > 0 || b.sent)).map(b => [b.id, { signed: { name: b.name, words: SIGNED, at: b.created_at }, mailed: [], deposit: b.sent ? null : card() }]));
  mem.credits ??= []; mem.terms ??= null; mem.helpers ??= [{ home: 'h1', email: HELPER }]; mem.letters ??= []; if (!mem.checks) Object.assign(mem, extras()); for (const t of mem.tasks) t.helper ??= !OWNERS.test(t.name); // a preview saved before these existed
  return mem;
};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch {} };
const over = (b: Booking) => !!b.hold_until && b.hold_until < new Date().toISOString();
const clash = (b: Booking) => {
  if (taken(b.status)) for (const x of load().bookings) if (x.id !== b.id && x.held && x.status === 'hold' && (over(x) || x.invite === b.invite)) x.status = 'expired';
  const others = load().bookings.filter(x => x.id !== b.id && x.home === b.home && taken(x.status)).map(x => ({ start: x.checkin, end: x.checkout }));
  if (taken(b.status) && overlaps(b.checkin, b.checkout, others)) throw new Error('Some of those nights are already taken. Please choose other dates.');
};

/** Keeps our fee on a guest we introduced in the last year, as the database does. */
const own = (b: Booking, h: HomeRow) => { if ((!b.sent && !b.channel) || b.status === 'blocked' || b.held || b.gift?.from) return; b.claim = whoseGuest(b, load().bookings, today()); if (b.claim && !b.claim.flag) { b.sent = false; b.our_pct = h.direct_pct; } };
const open = (h: HomeRow): SiteData => structuredClone({ id: h.id, slug: h.slug, settings: publicSettings(h.data), blocks: load().bookings.filter(b => b.home === h.id && taken(b.status) && !over(b)).map(b => ({ start: b.checkin, end: b.checkout })),
  reviews: load().reviews.filter(r => r.home === h.id && !r.removed_at).sort((a, b) => a.stayed < b.stayed ? 1 : -1).slice(0, 30).map(r => ({ first: r.first, month: r.stayed.slice(0, 7), words: r.words, reply: r.reply })) });
const small = async (file: File, size: number) => { const b = await shrink(file, size); return new Promise<string>(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(b); }); };
const review = (id: string) => { const r = load().reviews.find(r => r.id === id && !r.removed_at); if (!r) throw new Error('That review is no longer here.'); return r; };

/** A stay as its owner may see it. */
const seen = (b: Booking): Booking => {
  const claim = b.sent ? null : b.claim;
  if (!hidesContact(b, load().homes.find(h => h.id === b.home)?.data.payOnline, today())) return { ...b, claim };
  return { ...b, claim, hidden: true, email: '', phone: '', name: noContacts(b.name), message: noContacts(b.message), trip: Object.fromEntries(Object.entries(b.trip).map(([k, v]) => [k, noContacts(v ?? '')])) };
};

export const demoStore: Store = {
  demo: true,
  async getSites() { return load().homes.filter(h => h.status === 'live').map(open); },
  async getSite(slug) { const h = load().homes.find(h => h.slug === slug && h.status === 'live'); return h ? open(h) : null; },
  async request(r) {
    const d = load(), h = d.homes.find(h => h.id === r.home)!, for_ = d.invites.find(i => i.key === invited.get() && i.home === h.id && i.checkin === r.checkin && i.checkout === r.checkout), q = quote(h.data, r.checkin, r.checkout, r.guests, today(), for_ && { rate: for_.rate }, r.noRefund);
    if (q.error !== undefined) throw new Error(q.error);
    if (d.bookings.some(b => b.home === h.id && taken(b.status) && !over(b) && !(b.held && b.invite === invited.get()) && r.checkin < b.checkout && r.checkout > b.checkin)) throw new Error('Those dates were just taken. Please choose others.');
    const { sent: link, partner, noRefund = false, ...r2 } = r, via = d.invites.find(i => i.key === invited.get() && i.home === h.id), sent = !!link || (!!via && (!via.from_stay || !!d.bookings.find(b => b.id === via.from_stay)?.sent)) || d.bookings.some(b => b.home === h.id && b.sent && !b.channel && b.status === 'confirmed' && b.checkout <= today() && !!b.email && b.email.toLowerCase() === r.email.toLowerCase());
    const by = r.advisor && h.data.advisorPct ? { advisor: r.advisor, advisor_fee: Math.round((q.room) * h.data.advisorPct) / 100 } : { advisor: {} };
    d.bookings.push({ id: uid(), status: 'request', notes: '', paid: 0, card_paid: 0, channel: null, fee_pct: 0, sent, our_pct: sent ? 0 : h.direct_pct, total: q.total, created_at: new Date().toISOString(), guest_key: uid(), trip: {}, ...fixed(h, { channel: null, status: 'request' }), ...r2, ...by, no_refund: noRefund || !!h.data.noRefundOnly, invite: invited.get() });
    const who = (d.partners ?? []).find(p => p.key === partner && p.home === h.id && !p.ended_at), last = d.bookings.at(-1)!;
    if (who && !via) Object.assign(last, { partner: who.key, partner_pct: who.pct, partner_name: who.name, sent: true, our_pct: 0, advisor_fee: Math.round(q.room * who.pct) / 100 });
    own(last, h);
    const i = d.invites.find(i => i.key === invited.get()); if (i) i.used_at = new Date().toISOString();
    save(); return { ...!asksPrice(h.data) && { total: q.total }, key: d.bookings.at(-1)!.guest_key };
  },
  async communityOpen() { if (!OPEN) return false; const d = load(); return d.owners.some(o => o.home !== d.homes[0].id); },
  async guestStay(key) {
    const d = load(), b = d.bookings.find(b => b.guest_key === key && b.status !== 'blocked' && !b.held), h = d.homes.find(h => h.id === b?.home), now = today();
    if (!b || !h) return null;
    const sure = b.status === 'confirmed', direct = !b.channel, share = sure && direct && !b.advisor?.name && h.status === 'live' && now >= b.checkin, a = add(b.checkin, 364), z = add(b.checkout, 364);
    const hidden = hidesContact(b, h.data.payOnline, now), x = kept(b.id), unsigned = sure && !!b.needs_sign && !x.signed && b.checkout >= now, cards = sure && !!b.deposit && !b.sent && !x.deposit && !!h.data.payOnline && b.checkout >= now;
    const locked = sure && direct && (b.total > b.paid || unsigned || cards) && !!d.guides[h.id]?.entry;
    const agreement = x.signed ? { text: x.signed.words, name: x.signed.name, at: x.signed.at } : unsigned ? { text: filled(b, h.data), name: '', who: b.advisor?.name ? '' : b.name.trim(), at: null } : null;
    const deposit = b.deposit ? { amount: b.deposit, card: b.sent ? 'owner' as const : x.deposit?.dropped_at ? 'gone' as const : x.deposit ? 'saved' as const : cards ? 'needed' as const : 'owner' as const, asked: x.deposit?.asked ?? null, why: x.deposit?.why ?? '', taken: x.deposit?.taken ?? null, answer: x.deposit?.answer ?? '' } : null;
    const again = share && now >= b.checkout && !overlaps(a, z, open(h).blocks) && quote(h.data, a, z, b.guests ?? 1, now).error === undefined ? { in: a, out: z } : null;
    return structuredClone({ agreement, deposit, status: b.status, checkin: b.checkin, checkout: b.checkout, guests: b.guests, today: now, share, withdrawn: !!b.withdrawn, again: b.gift?.from ? null : again, gift: b.gift?.from ? b.gift as Gift : null, theirs: !!b.sent && direct, pay: !unsigned && sure && paysOwner(b, h.data.payOnline) && !b.gift?.from && b.total > b.paid ? d.guides[h.id]?.pay ?? '' : '', payable: !unsigned && sure && direct && !b.sent && !b.card_paid && b.total > b.paid && b.checkout >= now && !!h.data.payOnline, name: sure && direct && !b.advisor?.name ? b.name.split(' ')[0] : '', direct, total: direct && !b.gift?.from && !(asksPrice(h.data) && !b.paid && (['request', 'declined', 'expired'].includes(b.status) || b.withdrawn)) ? b.total : null, paid: direct ? b.paid : null,
      trip: sure ? b.trip : {}, slug: h.status === 'live' ? h.slug : null, home: h.data.home ?? {}, email: hidden ? '' : h.data.contactEmail, hidden, write: direct && !b.held && !!b.email && !['hold', 'expired', 'blocked'].includes(b.status) && b.checkout >= add(now, -30) && (hidden || !b.advisor?.name), asked: direct && !b.typed && !b.advisor?.name && b.message ? { body: b.message, at: b.created_at } : null, found: direct && !b.sent && b.our_pct > 0 && !!h.data.payOnline, said: d.letters.filter(l => l.booking === b.id && !l.to_team && (l.from_guest || !b.advisor?.name)).map(l => ({ id: l.id, read: !!l.read_at, reaction: l.reaction, body: l.body, at: l.sent_at, ours: !l.from_guest })), cancellation: b.no_refund ? NO_REFUND : h.data.cancellation, no_refund: !!b.no_refund, pay_by: sure && b.total > b.paid ? b.pay_by ?? null : null, opens: add(b.checkin, -7), locked, guide: sure && now >= add(b.checkin, -7) && now <= b.checkout && d.guides[h.id] ? { ...d.guides[h.id], ...(locked && { entry: '' }) } : null });
  },
  async sign(key, name, words) {
    const d = load(), b = d.bookings.find(b => b.guest_key === key), h = d.homes.find(h => h.id === b?.home);
    if (!b?.needs_sign || kept(b.id).signed) throw new Error('There is nothing to sign here.');
    if (!/\S\s+\S/.test(name.trim())) throw new Error('Please type your full name.');
    if (words !== filled(b, h!.data)) throw new Error('Your booking or the agreement has just changed. Refresh the page and read it again.');
    kept(b.id).signed = { name: name.trim(), words, at: new Date().toISOString() }; save();
  },
  async addCard(key) { const b = load().bookings.find(b => b.guest_key === key)!; kept(b.id).deposit = card(); save(); return undefined; },
  async mails(home) { return structuredClone((load().mails ?? []).filter(m => m.home === home)); },
  async saveMail(home, m) { const d = load(); d.mails = [...(d.mails ?? []).filter(x => x.home !== home || x.kind !== m.kind), { home, ...m }]; save(); },
  async stayTerms(id) { return structuredClone(kept(id)); },
  async askDeposit(id, amount, why) {
    const x = kept(id).deposit, b = load().bookings.find(b => b.id === id)!;
    if (!x || x.asked_at) throw new Error('You have already asked about this stay.');
    if (!(amount >= 1) || amount > (b.deposit ?? 0)) throw new Error('Please ask for an amount up to the damage deposit.');
    if (why.trim().length < 10) throw new Error('Please say what was damaged and what it costs to put right. The guest reads this.');
    Object.assign(x, { asked: amount, why: why.trim(), asked_at: new Date().toISOString() }); save(); return false;
  },
  async closeDeposit(id, amount, answer) {
    const x = kept(id).deposit; if (!x?.asked || x.answered_at) throw new Error('There is nothing left to answer here.');
    if (amount > x.asked) throw new Error('That is more than was asked.'); if (answer.trim().length < 3) throw new Error('Please say why. The guest and the owner read this.');
    Object.assign(x, { taken: amount, answer: answer.trim(), answered_at: new Date().toISOString(), dropped_at: new Date().toISOString() }); save(); return false;
  },
  async guestNote(key, t) { const b = load().bookings.find(b => b.guest_key === key); if (b?.status !== 'confirmed' || b.checkout < today()) throw new Error('This stay can no longer be changed here.'); b.trip = t; save(); },
  async guestWithdraw(key) { const b = load().bookings.find(b => b.guest_key === key); if (b?.status !== 'request') throw new Error('This request has already been answered. Write to the owners to change it.'); b.status = 'cancelled'; b.withdrawn = true; save(); },
  async pay(key) { const b = load().bookings.find(b => b.guest_key === key)!; b.card_paid = b.total - b.paid; b.paid = b.total; if (b.deposit) kept(b.id).deposit = card(); save(); return undefined; },
  async guestSaw(key, id) { const b = load().bookings.find(b => b.guest_key === key)!, n = load().letters.find(l => l.id === id)!; for (const l of load().letters) if (l.booking === b.id && !l.from_guest && l.sent_at <= n.sent_at) l.read_at ??= new Date().toISOString(); save(); },
  async guestReact(_, id, m) { const l = load().letters.find(l => l.id === id)!; l.reaction = m; l.read_at ??= new Date().toISOString(); save(); },
  async guestWrite(key, text, team = false) {
    const d = load(), b = d.bookings.find(b => b.guest_key === key)!, t = text.trim();
    if (t.length < 2) throw new Error('Please write something first, up to 2,000 letters.');
    d.letters.unshift({ id: uid(), booking: b.id, body: !team && hidesContact(b, d.homes.find(h => h.id === b.home)!.data.payOnline, today()) ? noContacts(t) : t, sent_at: new Date().toISOString(), from_guest: true, to_team: team }); save();
  },
  async passOn(key, sender, name) {
    const d = load(), b = d.bookings.find(b => b.guest_key === key)!, k = uid();
    if (d.invites.filter(i => i.from_stay === b.id).length >= 5) throw new Error('You have made five of these. Write to the owners for more.');
    d.invites.push({ kind: 'guest', home: b.home, sender, name, note: '', checkin: null, checkout: null, key: k, from_stay: b.id, opened_at: null, used_at: null, created_at: new Date().toISOString() }); save(); return k;
  },
  async hushed(home) { return load().hushed.filter(x => x.home === home && x.until >= today()).map(x => x.key); },
  async hush(home, key, until) { const d = load(); d.hushed = [...d.hushed.filter(x => x.home !== home || x.key !== key), { home, key, until }]; save(); },
  async openInvite(key, look) {
    const d = load(), i = d.invites.find(i => i.key === key), h = d.homes.find(h => h.id === i?.home);
    if (!i || !h) return null;
    if (!look) i.opened_at ??= new Date().toISOString(); save();
    const { kind, sender, name, note, checkin, checkout, rate } = i, x = homeOf(h.data);
    return { kind, sender, name, note, checkin, checkout, rate, slug: h.slug, held: d.bookings.find(b => b.held && b.invite === key && b.status === 'hold' && !over(b))?.hold_until?.slice(0, 10) ?? null, home: h.status === 'live' ? { name: x.name, photo: x.photos[0]?.src } : null };
  },
  async invites(home) { return structuredClone(load().invites.filter(i => i.home === home).reverse()); },
  async invite(i, hold) {
    const key = uid();
    if (hold) await this.insert({ home: i.home, status: 'hold', checkin: i.checkin!, checkout: i.checkout!, guests: null, name: `Held for ${i.name}`, email: '', phone: '', notes: '', total: 0, paid: 0, channel: null, fee_pct: 0, held: true, hold_until: new Date(Date.now() + hold * 864e5).toISOString() });
    if (hold) load().bookings.at(-1)!.invite = key;
    load().invites.push({ ...i, key, opened_at: null, used_at: null, created_at: new Date().toISOString() }); save(); return key;
  },
  async partners(home) { return structuredClone((load().partners ?? []).filter(p => p.home === home).reverse()); },
  async addPartner(p) { const d = load(), n = { ...p, key: uid(), page: uid(), opened: 0, ended_at: null, created_at: new Date().toISOString() }; (d.partners ??= []).push(n); save(); return structuredClone(n); },
  async changePartner(key, p) { Object.assign(load().partners!.find(x => x.key === key)!, p); save(); },
  async openPartner(key) { const d = load(), p = (d.partners ?? []).find(p => p.key === key && !p.ended_at), h = d.homes.find(h => h.id === p?.home && h.status === 'live'); if (!p || !h) return null; p.opened++; save(); return { name: p.name, agency: p.agency, slug: h.slug }; },
  async partnerPage(page) {
    const d = load(), p = (d.partners ?? []).find(p => p.page === page), h = d.homes.find(h => h.id === p?.home); if (!p || !h) return null;
    const { key, name, agency, pct, opened } = p, x = homeOf(h.data), live = h.status === 'live';
    return structuredClone({ key, name, agency, pct, opened, today: today(), on: !p.ended_at && live, slug: live ? h.slug : null, email: h.data.contactEmail, home: { name: x.name, photo: x.photos[0]?.src },
      stays: d.bookings.filter(b => b.partner === key && ['request', 'confirmed', 'declined', 'cancelled'].includes(b.status)).map(b => ({ checkin: b.checkin, checkout: b.checkout, status: b.status, pct: b.partner_pct ?? pct, fee: b.status === 'confirmed' ? Number(b.advisor_fee) : null, paid: b.status === 'confirmed' ? b.advisor_paid ?? null : null })) });
  },
  async withdraw(key) { const d = load(); for (const b of d.bookings) if (b.held && b.invite === key && b.status === 'hold') b.status = 'expired'; d.invites = d.invites.filter(i => i.key !== key); save(); },
  async guide(home) { return structuredClone(load().guides[home] ?? EMPTY_GUIDE); },
  async saveGuide(home, g) { const d = load(); d.guides[home] = { ...EMPTY_GUIDE, ...d.guides[home], ...g }; save(); },
  async apply(a) { const i = load().invites.find(i => i.key === invited.get()); if (i) i.used_at = new Date().toISOString(); load().applications.push({ invited_by: i?.sender ?? '', ...a, id: uid(), created_at: new Date().toISOString() }); save(); },
  async applications() { return structuredClone(load().applications); },
  async clearApplication(id) { const d = load(); d.applications = d.applications.filter(a => a.id !== id); save(); },
  async me() { const who = looking(); return who === 'out' ? null : who === 'helper' ? { email: HELPER, team: false } : { email: YOU, team: who === 'team' }; },
  async signInWithGoogle() { look(last()); }, async emailLink() { look(last()); }, async signOut() { try { localStorage.setItem(`${AS}-last`, looking()); } catch {} look('out'); },
  async homes() { const d = load(); return structuredClone(looking() === 'team' ? d.homes : looking() === 'helper' ? [] : d.homes.filter(h => d.owners.some(o => o.home === h.id && o.email === YOU))); },
  async saveHome(id, p) {
    const d = load();
    if (p.slug && d.homes.some(h => h.id !== id && h.slug === p.slug)) throw new Error('Another home already uses that web address.');
    const h = d.homes.find(h => h.id === id)!, n = structuredClone(p);
    if (n.data && !n.data.sample && !hasTerms(n.data)) { if (h.data.sample) throw new Error('Write your own cancellation terms first. Guests cannot book on empty or sample terms.'); n.data.sample = true; } // as the database does
    Object.assign(h, n); save();
  },
  async addHome(name, slug) {
    const d = load(), id = uid(), from = (x: { home: string }) => x.home === 'h2';
    if (d.homes.some(h => h.slug === slug)) throw new Error('Another home already uses that web address.');
    d.homes.push({ id, slug, status: 'draft', direct_pct: 10, stripe_account: null, payouts_on: false, created_at: new Date().toISOString(),
      data: { ...SAMPLE, baseRate: 1000, cleaningFee: 300, minNights: 3, maxGuests: 6, seasons: [], cancellation: '', home: { name } } });
    d.channels.push(...d.channels.filter(from).map(c => ({ ...c, id: uid(), home: id, live: false, export_key: uid() })));
    d.tasks.push(...d.tasks.filter(from).map(t => ({ ...t, id: uid(), home: id }))); save();
    return id;
  },
  async owners() { const d = load(), mine = await this.homes(); return structuredClone(d.owners.filter(o => mine.some(h => h.id === o.home))); },
  async addOwner(o) {
    const d = load(), email = o.email.trim().toLowerCase();
    if (d.owners.some(x => x.home === o.home && x.email === email)) throw new Error('That person is already an owner of this home.');
    d.owners.push({ home: o.home, email, main: !d.owners.some(x => x.home === o.home), waiting: true }); save(); return false;
  },
  async askAgain() { return false; },
  async makeMain(o) { if (load().owners.find(x => x.home === o.home && x.email === o.email)?.waiting) throw new Error('They need to sign in once first. Then you can make them the main owner.'); for (const x of load().owners) if (x.home === o.home) x.main = x.email === o.email; save(); },
  async removeOwner(o) { const d = load(); d.owners = d.owners.filter(x => x.home !== o.home || x.email !== o.email); save(); },
  async helpers(home) { return structuredClone(load().helpers.filter(h => h.home === home)); },
  async addHelper(h) {
    const d = load(), email = h.email.trim().toLowerCase();
    if (d.owners.some(x => x.home === h.home && x.email === email)) throw new Error('That person is an owner of this home, so they already see everything.');
    if (d.helpers.some(x => x.home === h.home && x.email === email)) throw new Error('That person is already on your list.');
    d.helpers.push({ home: h.home, email }); save(); return false;
  },
  async removeHelper(h) { const d = load(); d.helpers = d.helpers.filter(x => x.home !== h.home || x.email !== h.email); save(); },
  async board() {
    const d = load(), now = today(), at = looking() === 'helper' ? d.helpers.filter(h => h.email === HELPER).map(h => h.home) : [], tasks = d.tasks.filter(t => at.includes(t.home) && t.helper);
    return structuredClone({ today: now, homes: d.homes.filter(h => at.includes(h.id)).map(h => ({ id: h.id, name: homeOf(h.data).name })), tasks, done: d.done.filter(x => tasks.some(t => t.id === x.task)),
      stays: d.bookings.filter(b => at.includes(b.home) && b.checkout >= add(now, -14) && b.checkin <= add(now, 90) && (b.status === 'confirmed' || (b.status === 'blocked' && b.name === 'Owner stay'))).map(b => ({ id: b.id, home: b.home, checkin: b.checkin, checkout: b.checkout, guests: b.status === 'confirmed' ? b.guests : null, owners: b.status === 'blocked' })).sort((a, b) => a.checkin < b.checkin ? -1 : 1) });
  },
  async helperTick(booking, task, on) { await this.tick(booking, task, on); },
  async sendCheck(home, { files, note, wrong }, step) {
    if (wrong && !note.trim()) throw new Error('Please say what is wrong.');
    if (!files.length && !note.trim()) throw new Error('Please add a photo or a note first.');
    const photos: string[] = []; for (const f of files) { photos.push(await small(f, 700)); step?.(photos.length); }
    const who = looking() === 'helper' ? HELPER : YOU; load().checks.unshift({ id: uid(), home, by: who, me: false, note: note.trim(), wrong, at: new Date().toISOString(), settled: false, photos }); save();
  },
  async checks(home) { return structuredClone(load().checks.filter(c => c.home === home).map(c => ({ ...c, me: c.by === YOU })).sort((a, b) => a.at < b.at ? 1 : -1)); },
  async myChecks() { return structuredClone(load().checks.filter(c => c.by === HELPER && c.at > add(today(), -30)).map(c => ({ ...c, me: true })).sort((a, b) => a.at < b.at ? 1 : -1)); },
  async checkPhoto(id) { return id; }, // here a photo's id is the photo
  async settleCheck(id, on) { load().checks.find(c => c.id === id)!.settled = on; save(); },
  async dropCheck(id) { const d = load(); d.checks = d.checks.filter(c => c.id !== id); save(); },
  async myReview(key) {
    const d = load(), b = d.bookings.find(b => b.guest_key === key), r = b && d.reviews.find(r => r.booking === b.id);
    if (r) return { first: r.first, words: r.words, reply: r.reply, removed: r.removed_why };
    return b && b.status === 'confirmed' && !b.channel && !b.typed && !b.gift?.from && !b.advisor?.name && b.checkout <= today() && b.checkout >= add(today(), -365) ? { first: b.name.split(' ')[0], words: '', reply: '', removed: '' } : null;
  },
  async leaveReview(key, first, words) {
    const mine = await this.myReview(key), b = load().bookings.find(b => b.guest_key === key);
    if (!mine || !b || mine.words) throw new Error('You have already written about this stay, or it cannot be reviewed.');
    if (!first.trim()) throw new Error('Please add your first name.');
    if (words.trim().length < 10) throw new Error('Please write a sentence or two, up to 1,500 letters.');
    load().reviews.unshift({ id: uid(), booking: b.id, home: b.home, first: first.trim(), stayed: b.checkin, words: words.trim(), reply: '', created_at: new Date().toISOString(), reported_at: null, reported_why: '', removed_at: null, removed_why: '' }); save();
  },
  async dropReview(key) { const d = load(), b = d.bookings.find(b => b.guest_key === key); d.reviews = d.reviews.filter(r => r.booking !== b?.id || r.removed_at); save(); },
  async reviews(home) { return structuredClone(load().reviews.filter(r => !home || r.home === home).sort((a, b) => a.created_at < b.created_at ? 1 : -1)); },
  async replyReview(id, reply) { review(id).reply = reply.trim(); save(); },
  async reportReview(id, why) { if (!why.trim()) throw new Error('Please tell us what is wrong with it.'); Object.assign(review(id), { reported_at: new Date().toISOString(), reported_why: why.trim() }); save(); },
  async judgeReview(id, remove, why = '') { if (remove && !why.trim()) throw new Error('Please say which rule it breaks. The owner and the guest can see this.'); Object.assign(load().reviews.find(r => r.id === id)!, { reported_at: null, reported_why: '', removed_at: remove ? new Date().toISOString() : null, removed_why: remove ? why.trim() : '' }); save(); },
  async costs(home) { return structuredClone(load().costs.filter(c => c.home === home).sort((a, b) => a.paid_on < b.paid_on ? 1 : -1)); },
  async official(home) { return structuredClone((load().official ?? []).filter(o => o.home === home)); },
  async addOfficial(o) { const d = load(); d.official = [{ ...o, id: uid(), seen_on: today() }, ...d.official ?? []]; save(); },
  async checkOfficial(home) { const d = load(), y = Number(today().slice(0, 4)) + 1; d.official = [{ id: uid(), home, checkin: `${y}-05-20`, checkout: `${y}-05-24`, nightly: 1690, service: 250, flex: 1960, flex_service: 294, room: 'H3OVBC', seen_on: today(), auto: true }, { id: uid(), home, checkin: `${y}-05-10`, checkout: `${y}-05-14`, nightly: 1690, service: 250, full_price: 2280, flex: 1949, flex_service: 292, room: 'H3OVBC', seen_on: today(), auto: true }, { id: uid(), home, checkin: `${y}-02-02`, checkout: `${y}-02-06`, nightly: 1600, service: 240, full_price: 2160, room: 'H3OVB', seen_on: today(), auto: true }, { id: uid(), home, checkin: `${y}-07-06`, checkout: `${y}-07-10`, nightly: 1690, service: 250, full_price: 2280, room: 'H3OVBC', seen_on: today(), auto: true }, ...(d.official ?? []).filter(o => !o.auto)]; save(); return 4; },
  async rateRule(home) { return load().rules?.[home] ?? null; },
  async saveRateRule(home, r) { const d = load(); d.rules = { ...d.rules, [home]: r }; save(); },
  async removeOfficial(id) { const d = load(); d.official = (d.official ?? []).filter(o => o.id !== id); save(); },
  async addCost(c) { load().costs.unshift({ ...c, id: uid() }); save(); },
  async removeCost(id) { const d = load(); d.costs = d.costs.filter(c => c.id !== id); save(); },
  async list(home) { const old = add(today(), -14), year = yearOf(today()); return structuredClone(load().bookings.filter(b => home ? b.home === home : b.checkin >= year || b.checkout >= old || b.card_paid > 0)).map(b => looking() === 'team' ? b : seen(b)); },
  async settleGuest(id, ours) { const d = load(), b = d.bookings.find(b => b.id === id)!; b.claim_ok = new Date().toISOString(); b.sent = !ours; b.our_pct = ours ? d.homes.find(h => h.id === b.home)!.direct_pct : 0; save(); },
  async agreed() { return load().agreed !== false; },
  async agree() { load().agreed = true; save(); },
  async update(id, p, was) { const d = load(), i = d.bookings.findIndex(b => b.id === id); if (typeof was === 'string' ? d.bookings[i].status !== was : was && Number(d.bookings[i].paid) !== was.paid) throw new Error('This was already answered. Here is how it stands now.'); const old = d.bookings[i], n = { ...old, ...p }, days = d.homes.find(h => h.id === n.home)?.data.payDays; clash(n); if (n.partner_pct && Number(old.total) > 0 && n.total !== old.total && n.advisor_fee === old.advisor_fee && !n.advisor_paid) n.advisor_fee = Math.round(Number(old.advisor_fee) * n.total / old.total * 100) / 100; if (d.bookings[i].status === 'request' && n.status === 'confirmed' && days && n.total > n.paid) { const a = add(today(), days), z = add(n.checkin, -1); n.pay_by = a < z ? a : z < today() ? today() : z; } d.bookings[i] = n; save(); },
  async scheduleLink(home, fresh) { return `sample-${home}${fresh ? '-new' : ''}`; },
  async insert(b) { const n: Booking = { id: uid(), message: '', card_paid: 0, sent: true, typed: true, our_pct: 0, created_at: new Date().toISOString(), guest_key: uid(), trip: {}, ...fixed(load().homes.find(h => h.id === b.home), b), ...b }; if (b.checkout <= today()) Object.assign(n, { needs_sign: false, deposit: 0 }); clash(n); own(n, load().homes.find(h => h.id === b.home)!); load().bookings.push(n); save(); return n.id; },
  async channels(home) { return structuredClone(load().channels.filter(x => !home || x.home === home)); },
  async updateChannel(id, p) { Object.assign(load().channels.find(c => c.id === id)!, p); save(); },
  async addChannel(home, name) {
    const d = load();
    if (d.channels.some(c => c.home === home && c.name.toLowerCase() === name.toLowerCase())) throw new Error('That channel is already here.');
    d.channels.push({ id: uid(), home, name, kind: 'calendar', note: '', fee: null, live: false, listing_url: '', import_url: '', export_key: uid(), last_sync: null, last_error: '', sort: d.channels.length }); save();
  },
  async tasks(home) { return structuredClone(load().tasks.filter(x => !home || x.home === home)); },
  async done() { return structuredClone(load().done); },
  async addTask(t) { load().tasks.push({ id: uid(), ...t }); save(); },
  async taskFor(id, helper) { load().tasks.find(t => t.id === id)!.helper = helper; save(); },
  async removeTask(id) { const d = load(); d.tasks = d.tasks.filter(t => t.id !== id); d.done = d.done.filter(x => x.task !== id); save(); },
  async tick(booking, task, on) { const d = load(); d.done = d.done.filter(x => x.booking !== booking || x.task !== task); if (on) d.done.push({ booking, task }); save(); },
  async assistants() { return structuredClone(load().assistants ?? []); },
  async assistantChanges() { return []; },
  async letChange(client, changes) { const a = load().assistants?.find(a => a.client === client); if (a) a.changes = changes; save(); },
  async disconnect(client) { const d = load(); d.assistants = d.assistants?.filter(a => a.client !== client); save(); },
  async knock() { return { client: 'sample', name: 'Sample assistant', back: 'https://assistant.example/done' }; },
  async letIn(_, k, changes) { const d = load(); d.assistants = [...(d.assistants ?? []).filter(a => a.client !== k.client), { client: k.client, name: k.name, changes, created_at: new Date().toISOString(), used_at: null }]; save(); return undefined; },
  async turnAway() { return undefined; },
  async link(home) { return structuredClone(load().links?.find(l => l.home === home)); },
  async setLink(l) {
    if (!l.sites.length) throw new Error('Choose at least one booking site.');
    const d = load(); d.links = [...(d.links ?? []).filter(x => x.home !== l.home), { ...l, last_sync: null, last_error: '' }]; save();
  },
  async sync() { throw new Error('Calendar sync starts once Supabase is connected.'); },
  async notify() { return false; },
  async write(booking, text, auto) {
    const b = load().bookings.find(b => b.id === booking)!;
    if (hidesContact(b, load().homes.find(h => h.id === b.home)!.data.payOnline, today()) && noContacts(text) !== text) throw new Error('Please leave out phone numbers and email addresses for now. You can share them once this guest has paid.');
    if (!auto) for (const l of load().letters) if (l.booking === booking && l.from_guest) l.seen_at ??= new Date().toISOString();
    load().letters.unshift({ id: uid(), booking, body: text.trim(), sent_at: new Date().toISOString() }); save(); return true; },
  async talk(home) { const d = load(); return structuredClone(d.letters.filter(l => !l.to_team && (!home || d.bookings.find(b => b.id === l.booking)?.home === home))); },
  async saw(id) { const n = load().letters.find(l => l.id === id)!; for (const l of load().letters) if (l.booking === n.booking && l.sent_at <= n.sent_at && l.from_guest && !l.to_team) l.read_at ??= new Date().toISOString(); save(); },
  async react(id, m) { const l = load().letters.find(l => l.id === id)!; l.reaction = m; if (m) l.seen_at ??= new Date().toISOString(); save(); },
  async heard(id) { const n = load().letters.find(l => l.id === id)!; for (const l of load().letters) if (l.booking === n.booking && l.sent_at <= n.sent_at && l.from_guest) l.seen_at ??= new Date().toISOString(); save(); },
  async letters(booking) { return structuredClone(load().letters.filter(l => l.booking === booking && (!l.to_team || looking() === 'team'))); },
  async draft(_, text) {
    if (text.trim().length < 40) throw new Error('Please add a little more. If you pasted a link, open it, copy the words and paste those.');
    const none = Object.fromEntries([...PIECES.map(([k]) => [k, '']), ...COUNTS.map(([k]) => [k, 0])]) as Draft;
    return { ...none, headline: 'Sample headline, written from your words', intro: 'Sample introduction. No AI runs in this demo. On the real site this is written from what you pasted.', beds: 'Sample: a king in each of two rooms, and two doubles in the third.', rules: 'Sample: no smoking. No pets.', tips: 'Sample: the terrace is best just before sunset.', bedrooms: 3 };
  },
  // No AI runs in the demo. These sample answers show how it works, using the demo's own stays.
  async assist(home, q) {
    if (q.id) {
      const d = load(), b = d.bookings.find(b => b.id === q.id)!, name = homeOf(d.homes.find(h => h.id === home)!.data).name;
      return { text: `Hi ${b.name.split(' ')[0]},\n\nThank you for ${b.status === 'request' ? 'asking about' : 'booking'} ${name}, ${fmt(b.checkin)} to ${fmt(b.checkout)}. ${q.note ? q.note.trim().replace(/([^.!?])$/, '$1.') : b.message.includes('?') ? 'We will check your question and come back to you shortly.' : 'Please tell us if there is anything you need.'}\n\n(Sample draft. The real one answers from your home’s details.)` };
    }
    const d = load(), now = today(), asked = q.turns?.at(-1)?.content ?? '', mine = d.bookings.filter(b => b.home === home), wants = mine.filter(b => b.status === 'request' && b.checkin >= now);
    if (/close/i.test(asked)) {
      let from = add(now, 30); while (overlaps(from, add(from, 3), mine.filter(b => taken(b.status)).map(b => ({ start: b.checkin, end: b.checkout })))) from = add(from, 1);
      return { text: 'Sample answer: these are the next three free nights, about a month from now. Tap the button below if this is right.', changes: [{ code: `${from} ${add(from, 3)}`, says: `Close ${fmt(from)} to ${fmt(add(from, 3))} for the owners’ own stay, so nobody can book those nights.` }] };
    }
    const next = mine.filter(b => b.status === 'confirmed' && b.checkin >= now).sort((a, b) => a.checkin < b.checkin ? -1 : 1)[0];
    return { text: `Sample answer: ${wants.length ? `${wants.map(b => b.name).join(' and ')} ${wants.length > 1 ? 'are' : 'is'} waiting for your answer.` : 'Nobody is waiting for an answer.'}${next ? ` ${next.name} arrives next, on ${fmt(next.checkin)}.` : ''}` };
  },
  async yes(home, code) { const [checkin, checkout] = code.split(' '); await demoStore.insert({ home, status: 'blocked', checkin, checkout, name: 'Owner stay', guests: null, email: '', phone: '', notes: '', total: 0, paid: 0, channel: null, fee_pct: 0 }); return 'Done.'; },
  async creditTerms() { return load().terms; },
  async setCreditTerms(n) { load().terms = n; save(); },
  async credits(home) { return structuredClone(load().credits.filter(c => c.home === home).reverse()); },
  async payouts(home) { return structuredClone(load().payouts.filter(p => !home || p.home === home)); },
  async payOwner(id) { // the card charge is made up here; the real one comes from Stripe
    const d = load(), b = d.bookings.find(b => b.id === id)!, card_fee = Math.round(b.card_paid * 2.9 + 30) / 100, fee = ourFee(b), credit = Math.max(0, Math.min(fee, d.credits.filter(c => c.home === b.home && c.earned_at).reduce((n, c) => n + c.amount, 0))), our_fee = Math.round((fee - credit) * 100) / 100;
    if (credit) d.credits.push({ id: uid(), home: b.home, amount: -credit, name: '', booking: id, earned_at: new Date().toISOString(), created_at: new Date().toISOString() });
    d.payouts.push({ booking: id, home: b.home, gross: b.card_paid, card_fee, our_fee, credit, net: Math.round((b.card_paid - card_fee - our_fee) * 100) / 100, transfer: 'sample', created_at: new Date().toISOString() }); save();
  },
  async bankSession() { throw new Error('Bank setup starts once Stripe is connected.'); },
  async bankReady(home) { return load().homes.find(h => h.id === home)!.payouts_on; },
  async uploadPhoto(_, file) { // small, so a few fit in this browser's storage
    return small(file, 900);
  },
};
