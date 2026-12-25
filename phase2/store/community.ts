// The owners' community: Supabase when connected, this browser when not. Same split as ./index.ts.
import { cardOf, firstOf, titleOf, type Audience, type CaboEvent, type Card, type Club, type EventInput, type FeedFilter, type FeedItem, type Found, type LocalHelp, type LocalInput, type Message, type Named, type Monitor, type Profile, type ProfileInput, type Report, type Reported, type Room, type Visit, type Who } from '../lib/community.ts';
import { shrink } from '../../lib/image.ts';
import { add, today } from '../../lib/pricing.ts';
import { sb } from '../../lib/store/remote.ts';

export interface CommunityStore {
  demo: boolean;
  /** Everything but the messages. null when this person is not, or is no longer, a member. */
  load(): Promise<Club | null>;
  saveProfile(p: ProfileInput): Promise<void>;
  /** Joins the profile of a co-owner of the same home, under this person's own first name. */
  join(profile: string, first: string): Promise<void>;
  /** Leaves the profile, or takes the partner off it. The last to leave deletes it and everything they posted. */
  leave(partner?: boolean): Promise<void>;
  uploadPhoto(file: File): Promise<string>;
  /** Only for the person themselves unless `to` says otherwise. `shared: true` is the older way to say `to: 'owners'`. */
  addVisit(v: NewVisit): Promise<void>;
  shareVisit(id: string, to: Audience): Promise<void>;
  removeVisit(id: string): Promise<void>;
  /** Asks to be friends, or accepts if they asked first. A decline is never announced. */
  ask(profile: string): Promise<void>;
  answer(profile: string, yes: boolean): Promise<void>;
  withdraw(profile: string): Promise<void>;
  unfriend(profile: string): Promise<void>;
  /** Neither can see, find or ask the other. */
  block(profile: string): Promise<void>;
  unblock(profile: string): Promise<void>;
  /** Names at exactly this property and unit. A few tries a day. */
  find(property: string, unit: string): Promise<Found[]>;
  /** The newest 60 in a room, or the 60 before a moment. Oldest first. null when no longer a member. */
  messages(room: string, before?: string): Promise<Message[] | null>;
  post(room: string, body: string): Promise<void>;
  removeMessage(id: string): Promise<void>;
  /** Adds an event, or changes the one with this id. */
  saveEvent(id: string | null, e: EventInput): Promise<void>;
  cancelEvent(id: string): Promise<void>;
  /** Zero people means not going. */
  rsvp(event: string, people: number): Promise<void>;
  report(what: Reported, reason: string): Promise<void>;
  /** People owners here recommend, by name. null when no longer a member. */
  locals(): Promise<LocalHelp[] | null>;
  saveLocal(id: string | null, l: LocalInput): Promise<void>;
  /** Their own, or anyone's for our team. */
  removeLocal(id: string): Promise<void>;
  useLocal(id: string, on: boolean): Promise<void>;
  // The rest is for Superadmins only. The database refuses anyone else.
  monitor(): Promise<Monitor>;
  /** Messages from every room and events, newest first, 30 at a time. */
  feed(f: FeedFilter): Promise<FeedItem[]>;
  removeEvent(id: string): Promise<void>;
  clearReport(id: string): Promise<void>;
  hold(profile: string, on: boolean): Promise<void>;
  addRoom(name: string, about: string): Promise<void>;
  removeRoom(id: string): Promise<void>;
}

export interface NewVisit { arrive: string; leave: string; to?: Audience; shared?: boolean }
const toOf = (v: NewVisit): Audience => v.to ?? (v.shared ? 'owners' : 'me');

const RETRY = 'That did not go through. Please try again.';

/** P0001 is our own wording from the database. Anything else gets a plain sentence. */
async function rpc<T = void>(fn: string, args: object = {}): Promise<T> {
  const { data, error } = await (await sb()).rpc(fn, args);
  if (error) throw new Error(error.code === 'P0001' ? error.message : error.code === '23514' ? 'Something there is missing or too long.' : RETRY);
  return data as T;
}

const remoteCommunity: CommunityStore = {
  demo: false,
  load: () => rpc<Club | null>('community'),
  saveProfile: p => rpc('save_profile', { p }),
  join: (p_id, p_first) => rpc('join_profile', { p_id, p_first }),
  leave: (p_other = false) => rpc('leave_profile', { p_other }),
  async uploadPhoto(file) {
    const { data } = await (await sb()).auth.getSession(), body = await shrink(file, 640);
    const r = await fetch('/api/profile-photo', { method: 'POST', headers: { 'content-type': 'image/jpeg', authorization: `Bearer ${data.session?.access_token ?? ''}` }, body }).catch(() => { throw new Error(RETRY); });
    const d = await r.json().catch(() => null) as { url?: string; error?: string } | null;
    if (!d?.url) throw new Error(d?.error ?? RETRY);
    return d.url;
  },
  addVisit: v => rpc('add_visit', { p_arrive: v.arrive, p_leave: v.leave, p_to: toOf(v) }),
  shareVisit: (p_id, p_to) => rpc('share_visit', { p_id, p_to }),
  removeVisit: p_id => rpc('remove_visit', { p_id }),
  ask: p_id => rpc('ask_friend', { p_id }),
  answer: (p_id, p_yes) => rpc('answer_friend', { p_id, p_yes }),
  withdraw: p_id => rpc('withdraw_friend', { p_id }),
  unfriend: p_id => rpc('end_friend', { p_id }),
  block: p_id => rpc('block_profile', { p_id }),
  unblock: p_id => rpc('unblock_profile', { p_id }),
  find: (p_property, p_unit) => rpc<Found[]>('find_unit', { p_property, p_unit }),
  messages: (p_room, p_before) => rpc<Message[] | null>('room_messages', { p_room, p_before: p_before ?? null }),
  post: (p_room, p_body) => rpc('post_message', { p_room, p_body }),
  removeMessage: p_id => rpc('delete_message', { p_id }),
  saveEvent: (p_id, p) => rpc('save_event', { p_id, p }),
  cancelEvent: p_id => rpc('cancel_event', { p_id }),
  rsvp: (p_event, p_people) => rpc('rsvp', { p_event, p_people }),
  locals: () => rpc<LocalHelp[] | null>('local_list'),
  saveLocal: (p_id, p) => rpc('save_local', { p_id, p }),
  removeLocal: p_id => rpc('remove_local', { p_id }),
  useLocal: (p_id, p_on) => rpc('use_local', { p_id, p_on }),
  report: (what, p_reason) => 'local' in what ? rpc('report_local', { p_local: what.local, p_reason }) : rpc('report_post', { p_message: 'message' in what ? what.message : null, p_event: 'event' in what ? what.event : null, p_reason }),
  monitor: () => rpc<Monitor>('community_monitor'),
  feed: f => rpc<FeedItem[]>('community_feed', { p_room: f.room ?? null, p_profile: f.profile ?? null, p_words: f.words ?? '', p_events: !!f.events, p_before: f.before ?? null }),
  removeEvent: p_id => rpc('remove_event', { p_id }),
  clearReport: p_id => rpc('clear_report', { p_id }),
  hold: (p_id, p_on) => rpc('hold_profile', { p_id, p_on }),
  addRoom: (p_name, p_about) => rpc('add_room', { p_name, p_about }),
  removeRoom: p_id => rpc('remove_room', { p_id }),
};

// The demo. Everyone in it is made up, and it is seen as a Superadmin, who is also listed on the first home.
interface Post { id: string; room: string; from: string; by?: string; body: string; at: string }
interface Plan extends Omit<CaboEvent, 'host' | 'by' | 'me' | 'mine' | 'count' | 'coming' | 'going'> { by?: string; from: string; at: string; rsvps: { profile: string; people: number }[] }
interface Local extends LocalInput { id: string; from: string; by?: string; used: string[] }
interface Person extends Card { open?: boolean; findable?: boolean }
interface Trip { id: string; profile: string; arrive: string; leave: string; to: Audience }
interface Data { me: Profile | null; home: { property: string; unit: string }; people: Person[]; held: string[]; friends: string[]; waiting: string[]; asked: string[]; blocked: string[]; log: Monitor['log']; visits: Trip[]; rooms: Omit<Room, 'last'>[]; posts: Post[]; events: Plan[]; reports: Report[]; locals: Local[] }
const KEY = 'community-demo-4', ME = 'me', HOMES = [{ id: 'h1', name: 'Cabo Private Stays', own: true }];
const uid = () => crypto.randomUUID?.() ?? 'x' + Math.random().toString(36).slice(2) + Date.now();
let mem: Data | undefined;

/** Made up, on numbers that ring nowhere. */
const samples = (): Local[] => [
  { id: 'lo1', from: 'p-nora', by: 'Nora', work: 'clean', name: 'Sample Cleaning', phone: '+52 000 000 0001', site: '', words: 'A made-up entry. They have looked after our home for years and send a photo when they finish.', used: ['p-ines', 'p-otto'] },
  { id: 'lo2', from: 'p-rosa', work: 'repair', name: 'Example Repairs', phone: '+52 000 000 0002', site: 'repairs.example.com', words: 'Also made up. Fixed our terrace doors in one morning.', used: ['p-nora'] },
  { id: 'lo3', from: 'p-ines', by: 'Paul', work: 'chef', name: 'Chef Pretend', phone: '+52 000 000 0003', site: '', words: 'Made up too. Cooked for eight on our first night.', used: [] },
];

function seed(): Data {
  const day = (n: number) => add(today(), n), ago = (h: number) => new Date(Date.now() - h * 36e5).toISOString();
  const card = (id: string, name: string, o: Partial<Person>): Person => ({ id, kind: 'person', name, photo: '', place: '', about: '', interests: '', languages: '', since: null, contact: '', links: [], rents: false, homes: [], units: [], team: false, ...o });
  const visit = (profile: string, a: number, b: number, to: Audience = 'owners'): Trip => ({ id: uid(), profile, arrive: day(a), leave: day(b), to });
  const post = (room: string, from: string, h: number, body: string, by = ''): Post => ({ id: uid(), room, from, by, body, at: ago(h) });
  return {
    me: null, home: { property: 'one', unit: '' }, held: [], friends: ['p-nora', 'p-ines', 'p-team'], waiting: ['p-dario'], asked: [], blocked: [], log: [{ id: 'l1', by: 'Lia', action: 'Removed a message', about: 'Otto Sample in Welcome', copy: 'Anyone want to buy a jet ski?', at: ago(60) }, { id: 'l2', by: 'Lia', action: 'Added a room', about: 'Rentals', copy: '', at: ago(400) }], reports: [{ id: 'x1', message: 'p1', event: null, local: null, reason: 'Looks like an advert.', at: ago(3), text: 'Selling my old jet ski, great price, call today!!', profile: 'p-otto', name: 'Otto Sample', by: '', held: false, reporter: 'Rosa Example' }],
    locals: samples(),
    people: [
      card('p-nora', 'Nora & Theo', { kind: 'couple', place: 'Portland, Oregon', about: 'Slow mornings, long swims. We come down every winter and always cook too much.', interests: 'snorkeling, Cooking, Sunrise walks', languages: 'English, Greek', since: 2019, homes: ['Casa Example'], units: [{ property: 'one', unit: '803' }], rents: true }),
      card('p-rosa', 'Rosa Example', { place: 'Guadalajara', about: 'Architect. Happy to share who fixed our terrace.', interests: 'Design, Tennis, Mezcal', languages: 'Spanish, English', since: 2015, contact: '', links: [{ kind: 'instagram', value: 'rosa.example' }, { kind: 'email', value: 'rosa@example.com' }], open: true, units: [{ property: 'hacienda', unit: '' }] }),
      card('p-ines', 'Ines & Paul', { kind: 'couple', place: 'Montréal', about: 'New here, and still working out the water taxi.', interests: 'Sailing, Yoga', languages: 'French, English', since: 2026, units: [{ property: 'hacienda', unit: '14 B' }] }),
      card('p-otto', 'Otto Sample', { place: 'Denver', about: 'Mostly here for the fishing and the quiet.', interests: 'Fishing, Astronomy', languages: 'English', since: 2021, rents: true, open: true, units: [{ property: 'one', unit: '' }] }),
      card('p-uma', 'Uma Invented', { homes: ['Villa Sample'], findable: true, units: [{ property: 'hacienda', unit: '1204' }] }),
      card('p-dario', 'Dario Pretend', { units: [{ property: 'hacienda', unit: '' }] }),
      card('p-team', 'Lia', { team: true, open: true, units: [{ property: 'one', unit: '' }], place: 'Cabo San Lucas', about: 'Here most of the year. Tell me what would make this place better.', languages: 'English, Spanish' }),
    ],
    visits: [visit('p-nora', -4, 6), visit('p-rosa', -1, 3), visit('p-ines', 5, 15, 'friends'), visit('p-uma', 12, 20), visit('p-otto', 24, 31), visit('p-nora', 62, 80)],
    rooms: [{ id: 'r1', name: 'Welcome', about: 'Say hello and tell us what brings you to Cabo.' }, { id: 'r2', name: 'Local tips', about: 'Food, beaches, boats and things to do.' }, { id: 'r3', name: 'Home care', about: 'Plumbers, cleaners, paint and salt air.' }, { id: 'r4', name: 'Rentals', about: 'Renting out a home, here or elsewhere. Please leave out guests’ details.' }],
    posts: [
      post('r1', 'p-team', 74, 'Welcome, all. It is quiet in here by design. Who is around this month?'), post('r1', 'p-nora', 50, 'We are! In town until next week and up for a beach walk any morning.', 'Theo'),
      post('r1', 'p-ines', 27, 'Hello from a snowy Montréal. We just got our keys and arrive soon.', 'Ines'), post('r1', 'p-ines', 26.95, 'What should we not miss in our first week?', 'Paul'),
      post('r1', 'p-rosa', 5, 'The arch by water taxi, early, before the wind picks up.\nThen breakfast in town.'),
      post('r2', 'p-nora', 30, 'The Saturday market in San José had wonderful mangoes this week.', 'Nora'), post('r2', 'p-rosa', 8, 'Whales off the point this morning. Bring binoculars.'), post('r2', 'p-uma', 7, 'We saw them too. Two calves with them.'),
      post('r3', 'p-rosa', 90, 'Salt air tip: rinse the terrace hinges with fresh water once a month. Ours last twice as long.'), { id: 'p1', room: 'r4', from: 'p-otto', body: 'Selling my old jet ski, great price, call today!!', at: ago(4) },
    ],
    events: [
      { id: 'e1', at: ago(40), by: 'Nora', from: 'p-nora', title: 'Sunset supper', starts: day(2) + 'T17:15:00', place: 'Our terrace. We will send the way in', details: 'One long table, grilled fish and whatever the market had that morning. Come as you are.', most: 10, cancelled: false, rsvps: [{ profile: 'p-rosa', people: 2 }, { profile: 'p-otto', people: 1 }] },
      { id: 'e2', at: ago(70), from: 'p-team', title: 'Morning sail to the arch', starts: day(9) + 'T07:30:00', place: 'The marina, by the harbour steps', details: 'Out before the wind picks up, back in time for a late breakfast. Bring a light jacket.', most: 8, cancelled: false, rsvps: [{ profile: 'p-ines', people: 2 }] },
    ],
  };
}
const data = (): Data => {
  if (!mem) { try { mem = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? undefined; } catch {} }
  mem ??= seed(); mem.locals ??= samples(); for (const r of mem.reports) r.local ??= null; // a preview saved before these existed
  return mem;
};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch {} };
const mine = () => { const m = data().me; if (!m) throw new Error('Set up your profile first, so people know who you are.'); return m; };
const isFriend = (d: Data, id: string) => !!d.me && d.friends.includes(id);
const canSee = (d: Data, p: Person) => !d.held.includes(p.id) && !d.blocked.includes(p.id) && (!!p.open || isFriend(d, p.id));
const own = (p: Profile): ProfileInput => ({ ...p, units: HOMES.map(h => ({ home: h.id, ...data().home })) });
const cards = (d: Data): Card[] => [...d.me ? [cardOf({ ...own(d.me), id: ME }, HOMES, true)] : [], ...d.people.filter(p => canSee(d, p)).map(({ open: _, findable: __, ...c }) => c)];
const plain = (s: string) => s.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
const nameOf = (d: Data, id: string) => id === ME ? d.me ? titleOf(d.me) : '' : d.people.find(p => p.id === id)?.name ?? '';
const byOf = (d: Data, id: string, by = '') => id === ME ? d.me?.first ?? '' : by;
/** Which of a couple it was, for those who can see the card. */
const byFor = (d: Data, id: string, by = '') => whoOf(d, id)?.id ? byOf(d, id, by) : '';
const eventText = (e: Plan) => [e.title, e.place, e.details].filter(Boolean).join('\n');
/** Leaves out what people do to their own posts, as the database does. */
const note = (d: Data, action: string, about: string, copy = '', from = '') => { if (from !== ME) d.log.unshift({ id: uid(), by: d.me ? d.me.first || d.me.name : 'you@example.com', action, about, copy, at: new Date().toISOString() }); };
const whoOf = (d: Data, id: string, by = ''): Who | null => {
  if (id === ME && d.me) return { id, name: titleOf(d.me), kind: d.me.kind, photo: d.me.share.includes('photo') ? d.me.photo : '' };
  const p = d.people.find(p => p.id === id); if (!p || d.held.includes(id)) return null;
  return canSee(d, p) ? { id, name: p.name, kind: p.kind, photo: p.photo } : { id: null, name: by || (p.kind === 'couple' ? p.name : firstOf({ ...p, first: '' })), kind: by ? 'person' : p.kind, photo: '' };
};

const demoCommunity: CommunityStore = {
  demo: true,
  async load() {
    const d = data(), now = today(), named = (l: string[]): Named[] => d.me ? l.map(id => ({ id, name: nameOf(d, id) })) : [];
    return structuredClone({
      profile: d.me, homes: HOMES.map(h => ({ ...h, ...d.home })), offers: [], people: cards(d),
      circle: { friends: d.me ? d.friends.filter(id => !d.held.includes(id)) : [], waiting: named(d.waiting), asked: named(d.asked), blocked: named(d.blocked) },
      visits: d.visits.filter(v => v.leave >= now && (v.profile === ME || (!d.blocked.includes(v.profile) && !d.held.includes(v.profile) && (v.to === 'owners' || (v.to === 'friends' && isFriend(d, v.profile)))))).sort((a, b) => a.arrive < b.arrive ? -1 : 1)
        .map(({ to, profile, ...v }): Visit => { const who = whoOf(d, profile); return { ...v, who, profile: who?.id ?? null, shared: to !== 'me', ...profile === ME ? { to } : {} }; }),
      rooms: d.rooms.map(r => ({ ...r, last: d.posts.filter(p => p.room === r.id).map(p => p.at).sort().at(-1) ?? null })),
      events: d.events.filter(e => e.starts.slice(0, 10) >= now).sort((a, b) => a.starts < b.starts ? -1 : 1).map(({ from, rsvps, by, ...e }) => ({ ...e, by: byFor(d, from, by), me: from === ME, host: whoOf(d, from, by), mine: from === ME, count: rsvps.reduce((n, r) => n + r.people, 0), coming: rsvps.find(r => r.profile === ME)?.people ?? 0,
        going: rsvps.flatMap(r => { const w = whoOf(d, r.profile); return w ? [{ ...w, people: r.people }] : []; }) })),
      reports: d.reports.length,
    });
  },
  async locals() {
    const d = data(), on = (id: string) => !d.held.includes(id);
    return structuredClone(d.locals.filter(l => l.from === ME || (on(l.from) && !d.blocked.includes(l.from))).sort((a, b) => a.name.localeCompare(b.name))
      .map(({ from, by, used, ...l }) => ({ ...l, who: whoOf(d, from, by), by: byFor(d, from, by), mine: from === ME, uses: used.filter(on).length, used: used.includes(ME) })));
  },
  async saveLocal(id, l) {
    mine(); const d = data(), old = d.locals.find(x => x.id === id), last = (s: string) => s.replace(/\D/g, '').slice(-10), n: LocalInput = { work: l.work, name: l.name.trim(), phone: l.phone.trim(), site: l.site.trim(), words: l.words.trim() };
    if (!n.name) throw new Error('Please add their name.');
    if (!n.phone && !n.site) throw new Error('Please add a phone number or a website, so others can reach them.');
    const twin = n.phone && d.locals.find(x => x.id !== id && last(x.phone) === last(n.phone) && !d.held.includes(x.from) && !d.blocked.includes(x.from));
    if (twin) throw new Error(`${twin.name} is already on the list with that number. You can say you use them too.`);
    if (old) Object.assign(old, n); else d.locals.push({ ...n, id: uid(), from: ME, used: [] });
    save();
  },
  async removeLocal(id) { const d = data(), l = d.locals.find(l => l.id === id); if (l) note(d, 'Removed local help', nameOf(d, l.from), [l.name, l.words].filter(Boolean).join('\n'), l.from); d.locals = d.locals.filter(l => l.id !== id); d.reports = d.reports.filter(r => r.local !== id); save(); },
  async useLocal(id, on) { mine(); const l = data().locals.find(l => l.id === id); if (!l) throw new Error('That is no longer on the list.'); l.used = l.used.filter(x => x !== ME); if (on) l.used.push(ME); save(); },
  async saveProfile({ units, ...p }) { const d = data(); if (units[0]) d.home = { property: units[0].property, unit: units[0].unit.trim() }; d.me = { ...structuredClone(p), name: p.name.trim(), first: p.kind === 'couple' ? p.first.trim() : '', id: ME, held: false, partner: null }; save(); },
  async join() {},
  async leave() { const d = data(); d.me = null; d.visits = d.visits.filter(v => v.profile !== ME); d.posts = d.posts.filter(p => p.from !== ME); d.events = d.events.filter(e => e.from !== ME); d.locals = d.locals.filter(l => l.from !== ME); d.locals.forEach(l => { l.used = l.used.filter(x => x !== ME); }); d.events.forEach(e => { e.rsvps = e.rsvps.filter(r => r.profile !== ME); }); save(); },
  async uploadPhoto(file) { const b = await shrink(file, 320); return new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(b); }); },
  async addVisit(v) {
    if (v.leave <= v.arrive) throw new Error('Leaving must be after arriving.');
    if (v.leave < today()) throw new Error('Those dates are in the past.');
    data().visits.push({ arrive: v.arrive, leave: v.leave, to: toOf(v), id: uid(), profile: ME }); save();
  },
  async shareVisit(id, to) { data().visits.find(v => v.id === id)!.to = to; save(); },
  async removeVisit(id) { const d = data(); d.visits = d.visits.filter(v => v.id !== id); save(); },
  async ask(id) { mine(); const d = data(); if (d.waiting.includes(id)) return demoCommunity.answer(id, true); if (!d.asked.includes(id)) d.asked.push(id); save(); },
  async answer(id, yes) { mine(); const d = data(); d.waiting = d.waiting.filter(x => x !== id); if (yes) d.friends.push(id); save(); },
  async withdraw(id) { const d = data(); d.asked = d.asked.filter(x => x !== id); save(); },
  async unfriend(id) { const d = data(); d.friends = d.friends.filter(x => x !== id); save(); },
  async block(id) { const d = data(); for (const k of ['friends', 'waiting', 'asked'] as const) d[k] = d[k].filter(x => x !== id); d.blocked.push(id); save(); },
  async unblock(id) { const d = data(); d.blocked = d.blocked.filter(x => x !== id); save(); },
  async find(property, unit) {
    mine(); const d = data(); if (!property || !plain(unit)) throw new Error('Please give both the property and the unit.');
    return d.people.filter(p => p.findable && !d.held.includes(p.id) && !d.blocked.includes(p.id) && p.units.some(u => u.property === property && plain(u.unit) === plain(unit)))
      .map(p => ({ id: p.id, name: p.name, state: d.friends.includes(p.id) ? 'friends' : d.waiting.includes(p.id) ? 'waiting' : d.asked.includes(p.id) ? 'asked' : 'none' }));
  },
  async messages(room, before) { const d = data(); return structuredClone(d.posts.filter(p => p.room === room && (!before || p.at < before)).sort((a, b) => a.at < b.at ? -1 : 1).slice(-60).map(p => ({ id: p.id, body: p.body, at: p.at, me: p.from === ME, mine: p.from === ME, who: whoOf(d, p.from, p.by), by: byFor(d, p.from, p.by) }))); },
  async post(room, body) { mine(); data().posts.push({ id: uid(), room, from: ME, body: body.trim(), at: new Date().toISOString() }); save(); },
  async removeMessage(id) { const d = data(), p = d.posts.find(p => p.id === id); if (p) note(d, 'Removed a message', `${nameOf(d, p.from)} in ${d.rooms.find(r => r.id === p.room)?.name}`, p.body, p.from); d.posts = d.posts.filter(p => p.id !== id); d.reports = d.reports.filter(r => r.message !== id); save(); },
  async saveEvent(id, e) {
    const d = data(), old = d.events.find(x => x.id === id);
    if (!old) mine();
    if (e.starts < new Date(Date.now() - 7 * 36e5).toISOString().slice(0, 16)) throw new Error('Choose a time that has not passed.');
    if (old && e.most !== null && e.most < old.rsvps.reduce((n, r) => n + r.people, 0)) throw new Error('More people than that are already going.');
    if (old) { note(d, 'Changed an event', nameOf(d, old.from), eventText(old), old.from); Object.assign(old, e); } else d.events.push({ ...e, id: uid(), at: new Date().toISOString(), from: ME, cancelled: false, rsvps: [] });
    save();
  },
  async cancelEvent(id) { const d = data(), e = d.events.find(e => e.id === id)!; e.cancelled = true; note(d, 'Cancelled an event', nameOf(d, e.from), eventText(e), e.from); save(); },
  async rsvp(id, people) {
    const e = data().events.find(e => e.id === id)!;
    if (people) mine();
    const rest = e.rsvps.filter(r => r.profile !== ME);
    if (e.most !== null && people && rest.reduce((n, r) => n + r.people, people) > e.most) throw new Error('There is not enough room left for that many.');
    e.rsvps = people ? [...rest, { profile: ME, people }] : rest; save();
  },
  async report(what, reason) {
    const d = data(), post = 'message' in what ? d.posts.find(p => p.id === what.message) : undefined, e = 'event' in what ? d.events.find(e => e.id === what.event) : undefined, l = 'local' in what ? d.locals.find(l => l.id === what.local) : undefined, from = (post ?? e ?? l)?.from ?? '', by = byOf(d, from, (post ?? e ?? l)?.by);
    d.reports.push({ id: uid(), message: post?.id ?? null, event: e?.id ?? null, local: l?.id ?? null, reason, at: new Date().toISOString(), text: post?.body ?? e?.title ?? (l ? [l.name, l.words].filter(Boolean).join('\n') : ''), profile: from, name: nameOf(d, from), by, held: false, reporter: d.me ? titleOf(d.me) : null }); save();
  },
  async monitor() {
    const d = data(), all = [...d.me ? [{ id: ME, name: titleOf(d.me), homes: HOMES.map(h => h.name), on: d.me.open }] : [], ...d.people.map(p => ({ id: p.id, name: p.name, homes: p.homes, on: !!p.open }))];
    return structuredClone({ log: d.log, reports: d.reports.map(r => ({ ...r, held: d.held.includes(r.profile) })), members: all.sort((a, b) => a.name.localeCompare(b.name)).map(({ on, ...m }) => {
      const at = [...d.posts.filter(p => p.from === m.id), ...d.events.filter(e => e.from === m.id)].map(x => x.at).sort(), month = new Date(Date.now() - 30 * 864e5).toISOString();
      return { ...m, state: d.held.includes(m.id) ? 'paused' as const : on ? 'public' as const : 'private' as const, joined: on ? new Date(Date.now() - (m.id === ME ? 0 : 40 * 864e5)).toISOString() : null, last: on ? at.at(-1) ?? null : null, posts: on ? at.filter(x => x > month).length : null };
    }) });
  },
  async feed(f) {
    const d = data(), who = (from: string, by?: string) => ({ by: byOf(d, from, by), profile: from, name: nameOf(d, from), held: d.held.includes(from) }), w = (f.words ?? '').trim().toLowerCase();
    const all: FeedItem[] = [...f.events ? [] : d.posts.map(p => ({ id: p.id, kind: 'message' as const, room: p.room, room_name: d.rooms.find(r => r.id === p.room)?.name ?? '', text: p.body, at: p.at, starts: null, ...who(p.from, p.by) })),
      ...f.room ? [] : d.events.map(e => ({ id: e.id, kind: 'event' as const, room: null, room_name: 'Events', text: eventText(e), at: e.at, starts: e.starts, ...who(e.from, e.by) }))];
    return all.filter(x => (!f.room || x.room === f.room) && (!f.profile || x.profile === f.profile) && (!f.before || x.at < f.before) && x.text.toLowerCase().includes(w)).sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 30);
  },
  async removeEvent(id) { const d = data(), e = d.events.find(e => e.id === id); if (e) note(d, 'Removed an event', nameOf(d, e.from), eventText(e), e.from); d.events = d.events.filter(e => e.id !== id); d.reports = d.reports.filter(r => r.event !== id); save(); },
  async clearReport(id) { const d = data(), r = d.reports.find(r => r.id === id), p = d.posts.find(p => p.id === r?.message); if (r) note(d, 'Closed a report, nothing wrong', '', p?.body ?? '', p?.from ?? ME); d.reports = d.reports.filter(r => r.id !== id); save(); },
  async hold(id, on) { const d = data(); d.held = d.held.filter(x => x !== id); if (on) d.held.push(id); note(d, on ? 'Paused' : 'Showed again', nameOf(d, id)); save(); },
  async addRoom(name, about) { const d = data(); if (d.rooms.some(r => r.name === name.trim())) throw new Error('There is already a room with that name.'); d.rooms.push({ id: uid(), name: name.trim(), about: about.trim() }); note(d, 'Added a room', name.trim()); save(); },
  async removeRoom(id) { const d = data(), n = d.posts.filter(p => p.room === id).length; note(d, 'Removed a room', `${d.rooms.find(r => r.id === id)?.name}${n ? `, with ${n} ${n === 1 ? 'message' : 'messages'}` : ''}`); d.rooms = d.rooms.filter(r => r.id !== id); d.posts = d.posts.filter(p => p.room !== id); save(); },
};

export const community: CommunityStore = process.env.NEXT_PUBLIC_SUPABASE_URL ? remoteCommunity : demoCommunity;
