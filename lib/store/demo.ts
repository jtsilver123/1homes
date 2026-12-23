import { shrink } from '../image.ts';
import { add, overlaps, quote, today } from '../pricing.ts';
import { SITE } from '../site.ts';
import type { Booking, Channel, Done, Settings, Status, Task } from '../types.ts';
import type { Store } from './index.ts';

interface Data { settings: Settings; channels: Channel[]; bookings: Booking[]; tasks: Task[]; done: Done[] }
const KEY = 'casa-demo-4';
let mem: Data | undefined;

const uid = () => crypto.randomUUID?.() ?? 'x' + Math.random().toString(36).slice(2) + Date.now();
const taken = (s: Status) => s === 'hold' || s === 'confirmed' || s === 'blocked';

function seed(): Data {
  const S = structuredClone(SITE.demo), day = (n: number) => add(today(), n);
  const rows: [string, Channel['kind'], number | null, boolean, string][] = [
    ['Airbnb', 'calendar', 16, true, 'Widest reach. The 16% is the Mexico host fee.'],
    ['Vrbo', 'calendar', 12, true, 'Families and groups. Guests also pay Vrbo a service fee.'],
    ['Booking.com', 'calendar', 15, false, 'International guests. Around 15%; your agreement sets the exact rate.'],
    ['Plum Guide', 'calendar', 16.5, false, 'Vetted, design-led homes. Also a one-time $400 onboarding fee.'],
    ['Houfy', 'calendar', 0, false, 'No commission and a small audience. You take the payment.'],
    ['Furnished Finder', 'calendar', 0, false, 'Stays of 30 days or more. $199 a year instead of a commission.'],
    ['Google', 'manual', 0, false, 'Free listings in Search and Maps, only through an approved booking partner.'],
    ['Marriott Homes & Villas', 'manual', 15, false, 'Premium guests. Only through an approved management company.'],
    ['Craigslist', 'manual', 0, false, 'Free, with a high scam risk. Send people to this site to book.'],
    ['1 Homes', 'calendar', null, true, 'Add the fee from your rental agreement.'],
  ];
  const channels = rows.map(([name, kind, fee, live, note], i): Channel => ({ id: 'c' + i, name, kind, fee, live, note, listing_url: '', import_url: '', export_key: 'sample-key-' + i, last_sync: null, last_error: '', sort: i }));
  const free = { ...S, minNights: 1, seasons: S.seasons.map(s => ({ ...s, minNights: 1 })) };
  const b = (status: Status, a: number, n: number, name: string, channel: string | null, paid: boolean, message = ''): Booking => {
    const total = status === 'blocked' ? 0 : quote(free, day(a), day(a + n), 4).total ?? 0;
    return { id: uid(), status, checkin: day(a), checkout: day(a + n), guests: 4, name, email: status === 'blocked' ? '' : name.split(' ')[0].toLowerCase() + '@example.com', phone: '', message, notes: '', total, paid: paid ? total : 0, channel, fee_pct: channels.find(c => c.id === channel)?.fee ?? 0, created_at: new Date().toISOString() };
  };
  const jobs: [string, Task['anchor'], number][] = [
    ['Send arrival details to the guest', 'checkin', -7], ['Book the cleaner for departure day', 'checkin', -7], ['Check the home, pool and air conditioning', 'checkin', -1], ['Stock water, coffee and toiletries', 'checkin', -1],
    ['Clean the home and change the linens', 'checkout', 0], ['Check for damage and lost items', 'checkout', 0], ['Thank the guest and ask for a review', 'checkout', 1],
  ];
  const tasks = jobs.map(([name, anchor, days], i): Task => ({ id: 't' + i, name, anchor, days, sort: i }));
  const here = b('confirmed', -3, 5, 'Airbnb guest', 'c0', true);
  return { settings: S, channels, tasks, done: ['t0', 't1', 't2', 't3'].map(task => ({ booking: here.id, task })), bookings: [
    here, b('confirmed', 2, 5, 'Vrbo guest', 'c1', true),
    b('confirmed', 9, 6, 'Dana Whitlock', null, true), b('confirmed', 19, 7, 'Airbnb guest', 'c0', true), b('blocked', 31, 5, 'Owner stay', null, false),
    b('confirmed', 44, 8, 'Vrbo guest', 'c1', true), b('request', 58, 7, 'Priya Raman', null, false, 'Two couples and a toddler. Is there a crib?'), b('request', 62, 6, 'Tom Okafor', null, false),
  ] };
}

const load = (): Data => {
  if (!mem) { try { mem = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? undefined; } catch {} }
  return mem ??= seed();
};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch {} };
const clash = (b: Booking) => {
  const others = load().bookings.filter(x => x.id !== b.id && taken(x.status)).map(x => ({ start: x.checkin, end: x.checkout }));
  if (taken(b.status) && overlaps(b.checkin, b.checkout, others)) throw new Error('Those dates overlap another stay.');
};

export const demoStore: Store = {
  demo: true,
  async getSite() { const d = load(); return structuredClone({ settings: d.settings, blocks: d.bookings.filter(b => taken(b.status)).map(b => ({ start: b.checkin, end: b.checkout })) }); },
  async request(r) {
    const d = load(), q = quote(d.settings, r.checkin, r.checkout, r.guests);
    if (q.error !== undefined) throw new Error(q.error);
    d.bookings.push({ id: uid(), status: 'request', notes: '', paid: 0, channel: null, fee_pct: 0, total: q.total, created_at: new Date().toISOString(), ...r }); save();
    return { total: q.total };
  },
  async session() { return true; }, async signIn() {}, async signOut() {},
  async list() { return structuredClone(load().bookings); },
  async update(id, p) { const d = load(), i = d.bookings.findIndex(b => b.id === id), n = { ...d.bookings[i], ...p }; clash(n); d.bookings[i] = n; save(); },
  async insert(b) { const n: Booking = { id: uid(), message: '', created_at: new Date().toISOString(), ...b }; clash(n); load().bookings.push(n); save(); },
  async saveSettings(s) { load().settings = s; save(); },
  async channels() { return structuredClone(load().channels); },
  async updateChannel(id, p) { Object.assign(load().channels.find(c => c.id === id)!, p); save(); },
  async addChannel(name) {
    const d = load();
    if (d.channels.some(c => c.name.toLowerCase() === name.toLowerCase())) throw new Error('That channel is already here.');
    d.channels.push({ id: uid(), name, kind: 'calendar', note: '', fee: null, live: false, listing_url: '', import_url: '', export_key: uid(), last_sync: null, last_error: '', sort: d.channels.length }); save();
  },
  async tasks() { return structuredClone(load().tasks); },
  async done() { return structuredClone(load().done); },
  async addTask(t) { load().tasks.push({ id: uid(), ...t }); save(); },
  async removeTask(id) { const d = load(); d.tasks = d.tasks.filter(t => t.id !== id); d.done = d.done.filter(x => x.task !== id); save(); },
  async tick(booking, task, on) { const d = load(); d.done = d.done.filter(x => x.booking !== booking || x.task !== task); if (on) d.done.push({ booking, task }); save(); },
  async sync() { throw new Error('Calendar sync starts once Supabase is connected.'); },
  async notify() { return false; },
  async assist() { throw new Error('AI help starts once Supabase and an Anthropic key are connected.'); },
  async uploadPhoto(_, file) { // small, so a few fit in this browser's storage
    const b = await shrink(file, 900);
    return new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(b); });
  },
};
