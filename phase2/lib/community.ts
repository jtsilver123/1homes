import { add, nights } from '../../lib/pricing.ts';

/** Facts a person can show or hide one by one. */
export type Fact = 'photo' | 'place' | 'about' | 'interests' | 'languages' | 'since' | 'rents' | 'contact';
/** A way to reach someone outside the community. The value is kept clean: a number, an address or a name on that site. */
export type LinkKind = 'phone' | 'whatsapp' | 'email' | 'instagram' | 'facebook' | 'linkedin' | 'website';
export interface Reach { kind: LinkKind; value: string }
/** Who sees something: only the people on the profile, their friends, or any owner here. Guests never do. */
export type Audience = 'me' | 'friends' | 'owners';
export interface ProfileInput {
  kind: 'person' | 'couple'; name: string;
  /** The signed-in person's own first name, for a couple. */
  first: string; photo: string; place: string; about: string; interests: string; languages: string;
  /** The year they first owned here. */
  since: number | null; contact: string;
  /** Each starts as only theirs. */
  links: (Reach & { to: Audience })[];
  /** Homes they let members see by name. */
  homes: string[];
  share: Fact[];
  /** true: any owner here sees the card. false: friends only. */
  open: boolean;
  /** Owners who give the property and exact unit get this profile's name. */
  findable: boolean;
  unit_to: 'friends' | 'owners' | 'nobody';
  /** The property (an id from lib/properties.ts) and unit of each home this person owns. Kept with the home, for its owners and Superadmins only. */
  units: { home: string; property: string; unit: string }[];
}
/** The signed-in person's own profile, hidden facts included. `held`: a Superadmin paused it. `partner`: the second person on it; `leads` when their name comes first. */
export interface Profile extends Omit<ProfileInput, 'units'> { id: string; held: boolean; partner: Partner | null }
export interface Partner { first: string; leads: boolean }
/** A profile as friends, or any owner if it is public, receive it. Anything hidden arrives blank. */
export interface Card {
  id: string; kind: 'person' | 'couple'; name: string; photo: string; place: string; about: string; interests: string; languages: string;
  since: number | null; contact: string; links: Reach[]; rents: boolean; homes: string[]; units: { property: string; unit: string }[]; team: boolean;
}
/** `id` is null, and the name only a first name, when this person may not see their card. */
export interface Who { id: string | null; name: string; kind: 'person' | 'couple'; photo: string }
/** `to` comes with the person's own trips only. `shared`: someone besides them can see it. */
export interface Visit { id: string; profile: string | null; who: Who | null; arrive: string; leave: string; shared: boolean; to?: Audience }
export interface Named { id: string; name: string }
export type FriendState = 'friends' | 'waiting' | 'asked' | 'none';
export interface Found extends Named { state: FriendState }
/** One list for a couple. `waiting` asked them; `asked` they asked, and may have been declined without being told. */
export interface Circle { friends: string[]; waiting: Named[]; asked: Named[]; blocked: Named[] }
/** `own`: this person is listed on it, not only their partner. */
export interface OwnHome extends Named { own: boolean; property: string; unit: string }
export interface Room { id: string; name: string; about: string; last: string | null }
/** `who` is null when the writer is paused or no longer an owner. `by` is which of a couple wrote it. `mine`: this person or their partner did; `me`: this person. */
export interface Message { id: string; body: string; at: string; mine: boolean; me: boolean; who: Who | null; by: string }
/** `starts` is Cabo time, e.g. 2027-01-05T18:00:00. */
export interface EventInput { title: string; starts: string; place: string; details: string; most: number | null }
export interface CaboEvent extends EventInput { id: string; cancelled: boolean; host: Who | null; by: string; me: boolean; mine: boolean; count: number; coming: number; going: (Who & { people: number })[] }
export interface Report { id: string; message: string | null; event: string | null; local: string | null; reason: string; at: string; text: string; profile: string; name: string; by: string; held: boolean; reporter: string | null }
/** What Superadmins see. A private profile shows its name, homes and state only, so the rest is null. Trips, friends and units never appear. */
export interface Monitor {
  reports: Report[];
  members: { id: string; name: string; homes: string[]; state: 'public' | 'private' | 'paused'; joined: string | null; last: string | null; posts: number | null }[];
  log: { id: string; by: string; action: string; about: string; copy: string; at: string }[];
}
/** The kinds of local help, in the order the page shows them. Must match the check on `locals` in the database. */
export const WORK = { clean: 'Cleaning', repair: 'Repairs', chef: 'Chef', driver: 'Driver', other: 'Something else' } as const;
export type Work = keyof typeof WORK;
export interface LocalInput { work: Work; name: string; phone: string; site: string; words: string }
/** Someone an owner here recommends. `uses`: how many others say they use them too. `used`: this person does. */
export interface LocalHelp extends LocalInput { id: string; who: Who | null; by: string; mine: boolean; uses: number; used: boolean }
/** What a member can report. */
export type Reported = { message: string } | { event: string } | { local: string };
export interface FeedItem { id: string; kind: 'message' | 'event'; room: string | null; room_name: string; text: string; at: string; starts: string | null; profile: string; name: string; by: string; held: boolean }
export interface FeedFilter { room?: string; profile?: string; words?: string; events?: boolean; before?: string }
/** Everything but the messages. `reports` is how many are waiting, and 0 for anyone but a Superadmin. */
export interface Club {
  profile: Profile | null; homes: OwnHome[]; offers: Named[]; circle: Circle;
  people: Card[]; visits: Visit[]; rooms: Room[]; events: CaboEvent[]; reports: number;
}

export const NEW: ProfileInput = { kind: 'person', name: '', first: '', photo: '', place: '', about: '', interests: '', languages: '', since: null, contact: '', links: [], homes: [], share: ['photo', 'place', 'about', 'interests', 'languages', 'since'], open: false, findable: true, unit_to: 'friends', units: [] };

/** "Ana & Alex" once both of a couple have joined, or the name they typed. Must match title_of() in the database. */
export const titleOf = (p: Pick<ProfileInput, 'kind' | 'name' | 'first'> & { partner?: Partner | null }) => {
  const a = p.first.trim(), b = p.partner?.first;
  return p.kind === 'couple' && a && b ? (p.partner!.leads ? `${b} & ${a}` : `${a} & ${b}`) : p.name.trim();
};
/** What someone who may not see the card gets instead. Must match who() in the database. */
export const firstOf = (p: Pick<ProfileInput, 'kind' | 'name' | 'first'>) => (p.kind === 'couple' && p.first.trim()) || p.name.trim().split(' ')[0];
/** The quiet words after a first name: "of Ana & Alex", or "with Ana" when the writer has since left that profile. */
export const beside = (who: Pick<Who, 'name' | 'kind'>) => `${who.kind === 'couple' ? 'of' : 'with'} ${who.name}`;
/** What a friend, or any owner, sees of a profile. Must match profile_card() in supabase/migrations/0014_socials.sql; the tests compare the two. */
export function cardOf(p: ProfileInput & { id?: string; partner?: Partner | null }, homes: Named[], team = false, friend = true): Card {
  const on = (f: Fact, v: string) => p.share.includes(f) ? v : '';
  return { id: p.id ?? '', kind: p.kind, name: titleOf(p), photo: on('photo', p.photo), place: on('place', p.place.trim()), about: on('about', p.about.trim()), interests: on('interests', p.interests.trim()),
    languages: on('languages', p.languages.trim()), since: p.share.includes('since') ? p.since : null, contact: on('contact', p.contact.trim()), rents: p.share.includes('rents'),
    links: p.links.filter(l => l.to === 'owners' || (l.to === 'friends' && friend)).map(({ kind, value }) => ({ kind, value })),
    homes: homes.filter(h => p.homes.includes(h.id)).map(h => h.name),
    units: homes.flatMap(h => { const u = p.units.find(u => u.home === h.id); return u?.property ? [{ property: u.property, unit: p.unit_to === 'owners' || (p.unit_to === 'friends' && friend) ? u.unit.trim() : '' }] : []; }), team };
}

export const REACH: Record<LinkKind, { name: string; hint: string; site?: string }> = {
  phone: { name: 'Phone', hint: '+1 503 555 0100' }, whatsapp: { name: 'WhatsApp', hint: '+1 503 555 0100' }, email: { name: 'Email', hint: 'you@example.com' },
  instagram: { name: 'Instagram', hint: '@yourname', site: 'instagram.com' }, facebook: { name: 'Facebook', hint: 'facebook.com/yourname', site: 'facebook.com' },
  linkedin: { name: 'LinkedIn', hint: 'linkedin.com/in/yourname', site: 'linkedin.com' }, website: { name: 'Website', hint: 'yoursite.com' },
};
/** What someone typed or pasted as the plain value we keep, or '' when it does not look right. A link can only ever lead to the site it names. */
export function reachOf(kind: LinkKind, typed: string): string {
  const s = typed.trim();
  if (kind === 'phone' || kind === 'whatsapp') { const n = s.replace(/[^\d+]/g, ''); return /^\+?\d{7,15}$/.test(n) && /^[\d\s().+-]+$/.test(s) ? s : ''; }
  if (kind === 'email') return /^[^@\s<>"?&]+@[^@\s<>"?&]+\.[^@\s<>"?&]+$/.test(s) ? s : '';
  if (kind === 'website') { try { const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); return u.hostname.includes('.') && !u.username ? (u.host + u.pathname + u.search).replace(/\/$/, '') : ''; } catch { return ''; } }
  const site = REACH[kind].site!, path = s.replace(/^https?:\/\//i, '').replace(new RegExp(`^(?:[a-z-]+\\.)?${site.replace('.', '\\.')}/`, 'i'), '').replace(/^@/, '').split('#')[0];
  if (kind === 'facebook' && /^profile\.php\?id=\d+/.test(path)) return path.match(/^profile\.php\?id=\d+/)![0];
  const name = path.split('?')[0].replace(/\/$/, '').replace(kind === 'linkedin' ? /^in\// : /^$/, '');
  return /^[\p{L}\d._%-]{1,100}$/u.test(name) ? name : '';
}
/** Where a kept value leads. It is checked again here, since it came from someone else. */
export function hrefOf({ kind, value }: Reach): string | undefined {
  const v = reachOf(kind, value); if (!v) return undefined;
  const n = v.replace(/[^\d+]/g, '');
  return kind === 'phone' ? `tel:${n}` : kind === 'whatsapp' ? `https://wa.me/${n.replace('+', '')}` : kind === 'email' ? `mailto:${v}` : kind === 'website' ? `https://${v}` : `https://www.${REACH[kind].site}/${kind === 'linkedin' ? 'in/' : ''}${v}`;
}

export const words = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);
/** "Sam and Alex" gives S and A; "Rosa Lind" gives R. */
export const initials = (w: { name: string; kind: string }) => w.kind === 'couple' ? w.name.split(/\s*(?:&|,|\band\b)\s*/i).filter(Boolean).slice(0, 2).map(x => x[0].toUpperCase()) : [(w.name[0] ?? '?').toUpperCase()];
export const hereNow = (v: Visit, now: string) => v.arrive <= now && v.leave >= now;
/** Days two stays share, both ends counted. */
export const shared = (a: Pick<Visit, 'arrive' | 'leave'>, b: Pick<Visit, 'arrive' | 'leave'>) => {
  const from = a.arrive > b.arrive ? a.arrive : b.arrive, to = a.leave < b.leave ? a.leave : b.leave;
  return from <= to ? nights(from, to) + 1 : 0;
};
export const until = (day: string, now: string) => { const n = nights(now, day); return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : n < 14 ? `in ${n} days` : n < 60 ? `in ${Math.round(n / 7)} weeks` : `in ${Math.round(n / 30)} months`; };
/** A moment as its day in Cabo, which is UTC-7 all year. */
export const caboDay = (at: string) => new Date(Date.parse(at) - 7 * 36e5).toISOString().slice(0, 10);
export const caboTime = (at: string) => clock(new Date(Date.parse(at) - 7 * 36e5).toISOString());
/** "6:30 pm" from a Cabo time such as 2027-01-05T18:30. */
export const clock = (s: string) => new Date(s.slice(0, 16) + 'Z').toLocaleTimeString('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }).replace(/\s?([AP])M/, (_, x: string) => ` ${x.toLowerCase()}m`);
export const dayName = (d: string, now: string) => d === now ? 'Today' : d === add(now, -1) ? 'Yesterday' : new Date(d + 'T00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
/** Room for how many more, or null when there is no limit. The people this person already brings are theirs to keep. */
export const roomFor = (e: CaboEvent) => e.most === null ? null : Math.max(0, e.most - e.count + e.coming);
