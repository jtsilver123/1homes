import { useRef, useState, type ReactNode } from 'react';
import { lapsed } from '@/lib/advice';
import { dueNow, jobs } from '@/lib/checklist';
import { fmt, usd } from '@/lib/format';
import { advisorFee, channelFee, kept, ourFee } from '@/lib/money';
import { add, today } from '@/lib/pricing';
import { LOGOS } from '@/lib/site';
import { store } from '@/lib/store';
import type { Booking, Channel, Done, HomeRow, HomeStatus, Letter, Me, Owner, Payout, Settings, Status, Task } from '@/lib/types';

export const LABEL: Record<Status, string> = { request: 'Request', hold: 'Paying now', confirmed: 'Confirmed', blocked: 'Closed', declined: 'Declined', cancelled: 'Cancelled', expired: 'Expired', conflict: 'Double booked' };
export const HOME_STATUS: Record<HomeStatus, string> = { draft: 'Not live yet', live: 'Live', paused: 'Hidden' };
const HUE: Record<string, string> = { Airbnb: '#d8405a', Vrbo: '#1f5fbf', 'Booking.com': '#12408f', 'Plum Guide': '#6b2f56', Houfy: '#2b7a6b', 'Furnished Finder': '#9a5b13', Google: '#3a7a3f', 'Marriott Homes & Villas': '#8c2f2a', Craigslist: '#5a3a8c', '1 Homes': '#55504a', Direct: '#1d1c1a' };

export const active = (b: Booking) => b.status === 'confirmed' || b.status === 'blocked' || (b.status === 'hold' && !lapsed(b));
export const dates = (b: Pick<Booking, 'checkin' | 'checkout'>) => `${fmt(b.checkin)} to ${fmt(b.checkout)}`;
export const sourceOf = (b: Pick<Booking, 'channel'>, channels: Channel[]) => channels.find(c => c.id === b.channel)?.name ?? 'Direct';
export const sum = <T,>(l: T[], f: (x: T) => number) => l.reduce((n, x) => n + f(x), 0);
export const requestsOf = (l: Booking[]) => l.filter(b => b.status === 'request' && b.checkin >= today());
export const clashesOf = (l: Booking[]) => l.filter(b => b.status === 'conflict');
export const keeps = (mine: boolean) => mine ? 'you keep' : 'owner keeps';
/** Whether we take a fee here. Without one, it is left out of every breakdown. */
export const hasFee = (h: HomeRow, l: Pick<Booking, 'our_pct'>[] = []) => +h.direct_pct > 0 || l.some(b => b.our_pct > 0);
/** A timestamp as the day it was in Cabo. */
export const day = (at: string) => fmt(add(new Date(Date.parse(at) - 7 * 36e5).toISOString().slice(0, 10), 0), { month: 'short', day: 'numeric', year: 'numeric' });

/** What a new or existing stay looks like in the edit window. */
export type Draft = Partial<Booking> & Pick<Booking, 'status' | 'checkin' | 'checkout'> & { /** Opened to answer a message. */ talk?: boolean };

/** What an invitation starts with. */
export interface Asked { in?: string; out?: string }

/** Shows a short note. With `undo`, the note offers to take the change back. */
export type Say = (text: string, bad?: boolean, undo?: () => void) => void;

export type Tab = 'Today' | 'Welcome' | 'People' | 'Invite' | 'Bookings' | 'Messages' | 'Calendar' | 'Checklist' | 'Channels' | 'Rates' | 'Payouts' | 'Home' | 'Assistant' | 'Setup' | 'Rules' | 'Settings';
/** Everything loaded: one home's records, or all of them on the team's first page. */
export interface Data { bookings: Booking[]; channels: Channel[]; tasks: Task[]; done: Done[]; payouts: Payout[]; letters: Letter[] }

export interface Answered { what: 'approve' | 'more' | 'decline'; names: string; email: string; home: string | null; told: boolean; /** They came for the community and do not rent. */ stays?: boolean }

export interface ViewProps extends Data {
  me: Me; home: HomeRow; homes: HomeRow[]; settings: Settings; owners: Owner[];
  /** The person signed in owns this home: any owner, and us while ours is the only one. */
  mine: boolean;
  /** Looks after the bank and who has access: a Superadmin, or the home's main owner. */
  main: boolean;
  /** The owners' community is open. */
  club: boolean;
  social(): void;
  open(id: string, tab?: Tab): Promise<void>;
  go(tab: Tab): void;
  /** An owner's application was answered: what happened, and what comes next. */
  answered(x: Answered): void;
  edit(b: Draft): void;
  /** Opens Invite with these already filled in. */
  invite(p: Asked): void;
  asked?: Asked & { n: number };
  say: Say;
  /** Runs a change, reloads everything, and reports the result. */
  act(f: () => Promise<unknown>, done?: string, undo?: () => Promise<unknown>): Promise<boolean>;
  reload(): Promise<void>;
}

// One save at a time, each built on what is stored now, so a photo and a line of text saved together both stay.
let queue: Promise<unknown> = Promise.resolve();
export function saveData(id: string, change: (s: Settings) => Settings): Promise<void> {
  const next = queue.catch(() => {}).then(async () => {
    const row = (await store.homes()).find(h => h.id === id);
    if (!row) throw new Error('This home could not be loaded. Sign in again.');
    await store.saveHome(id, { data: change(row.data) });
  });
  queue = next;
  return next;
}

export type PayState = 'paid' | 'soon' | 'ready' | 'bank' | 'closed' | 'kept';
/** Where the money for a stay paid here has got to. */
export const payState = (b: Booking, home: HomeRow, payouts: Payout[]): PayState => payouts.some(p => p.booking === b.id) ? 'paid'
  : b.status !== 'confirmed' ? 'closed' : home.data.ours ? 'kept' : b.checkin > today() ? 'soon' : home.payouts_on ? 'ready' : 'bank';

/** Paid by card here, then called off, and the money is still with us. */
export const toRefund = (b: Booking) => b.card_paid > 0 && !b.refunded_at && (b.status === 'cancelled' || b.status === 'declined');

/** Thanking a direct guest has its own card on Today, which ticks this job too. */
export const thanked = (j: { task: { name: string }; booking: Booking }) => /^thank/i.test(j.task.name) && !j.booking.channel && !!j.booking.email && !j.booking.advisor?.name;
export const dueCount = (d: Pick<Data, 'bookings' | 'tasks' | 'done'>) => dueNow(jobs(d.bookings, d.tasks, d.done), today()).filter(j => !thanked(j)).length;
export const pickHome = (d: Data, id: string): Data => {
  const bookings = d.bookings.filter(b => b.home === id), ids = new Set(bookings.map(b => b.id));
  return { bookings, channels: d.channels.filter(c => c.home === id), tasks: d.tasks.filter(t => t.home === id), done: d.done.filter(x => ids.has(x.booking)), payouts: d.payouts.filter(p => p.home === id), letters: d.letters.filter(l => ids.has(l.booking!)) };
};

export function Badge({ name }: { name: string }) {
  const logo = LOGOS[name];
  return <span className="bd">{logo ? <img src={logo} alt="" /> : <i aria-hidden="true" style={{ background: HUE[name] ?? '#625d55' }}>{name === 'Direct' ? 'D' : name.split(/[ .]+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</i>}{name}</span>;
}
export const Pill = ({ kind, children }: { kind: string; children: ReactNode }) => <span className={`pill ${kind}`}>{children}</span>;
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;

/** A small button that asks once more before it acts. */
export function Sure({ label, ask, yes, no = 'Keep', say, look = 'link', go }: { /** Its class. Empty makes it a main button. */ look?: string; label: string; ask?: string; yes: string; no?: string; say?: string; go(): unknown }) {
  const [sure, setSure] = useState(false), [busy, setBusy] = useState(false), back = useRef(false), at = useRef(0);
  const stop = () => { back.current = true; setSure(false); };
  return sure ? <span className="acts sure" role="group" aria-label={ask ?? yes}>{ask && <span>{ask}</span>}<button type="button" autoFocus disabled={busy} onClick={async () => { if (Date.now() - at.current < 400) return; // the second half of a double tap
    setBusy(true); await go(); setBusy(false); setSure(false); }}>{busy ? 'One moment…' : yes}</button><button type="button" className="ghost" disabled={busy} onClick={stop}>{no}</button></span>
    : <button type="button" className={look} aria-label={say} ref={b => { if (b && back.current) { back.current = false; b.focus(); } }} onClick={() => { at.current = Date.now(); setSure(true); }}>{label}</button>;
}

/** "Platform $120, our fee $80", leaving out what is zero. */
const feesText = (b: Pick<Booking, 'total' | 'fee_pct' | 'our_pct' | 'advisor_fee'>) => [channelFee(b) ? `platform\u00a0${usd(channelFee(b))}` : '', ourFee(b) ? `our\u00a0fee\u00a0${usd(ourFee(b))}` : '', advisorFee(b) ? `advisor\u00a0${usd(advisorFee(b))}` : ''].filter(Boolean).join(', ');

export function Row({ b, channels, edit }: { b: Booking } & Pick<ViewProps, 'channels' | 'edit'>) {
  const fees = feesText(b);
  return <button className={`row ${b.status} ${active(b) ? '' : 'closed'}`} onClick={() => edit(b)}>
    <b>{b.name || 'No name'}</b><span>{dates(b)}</span>
    <span>{b.status !== 'blocked' && <Badge name={sourceOf(b, channels)} />}</span><span className="tag">{b.held && b.status === 'hold' ? 'Held' : LABEL[b.status]}</span>
    <span>{b.gift?.from ? <span className="small">Your gift</span> : b.total ? <>{usd(kept(b))} kept<br /><span className="small">of {usd(b.total)}{fees && `, ${fees}`}</span></> : b.channel ? <span className="small">Add the price</span> : null}</span>
  </button>;
}

/** Something that can wait: one quiet line that says what is inside, opened only by those who want it. */
/** Opens a closed row on the page just chosen, once it is there. */
export const reveal = (id: string, tries = 20) => { const e = document.getElementById(id) as HTMLDetailsElement | null; if (e) { e.open = true; e.scrollIntoView({ block: 'center' }); e.querySelector('summary')?.focus({ preventScroll: true }); } else if (tries) setTimeout(reveal, 100, id, tries - 1); };
export const More = ({ id, title, hint, children }: { id?: string; title: string; hint?: string; children: ReactNode }) => <details className="card more" id={id}><summary><b>{title}</b>{hint && <span>{hint}</span>}</summary><div>{children}</div></details>;

/** The home's own address on the site. */
export const SlugField = ({ value, set }: { value: string; set(v: string): void }) => <label>Web address<span className="pre"><span aria-hidden="true">/homes/</span><input required maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Small letters, numbers and single dashes" autoCapitalize="none" spellCheck={false} value={value} onChange={e => set(e.target.value.toLowerCase().replace(/\s+/g, '-'))} /></span></label>;
