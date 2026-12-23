import type { Booking, Channel, Done, Settings, Status, Task } from '@/lib/types';
import { fmt, usd } from '@/lib/format';
import { SITE } from '@/lib/site';

export const LABEL: Record<Status, string> = { request: 'Request', hold: 'Paying now', confirmed: 'Confirmed', blocked: 'Blocked', declined: 'Declined', cancelled: 'Cancelled', expired: 'Expired', conflict: 'Double booked' };
const HUE: Record<string, string> = { Airbnb: '#d8405a', Vrbo: '#1f5fbf', 'Booking.com': '#12408f', 'Plum Guide': '#6b2f56', Houfy: '#2b7a6b', 'Furnished Finder': '#9a5b13', Google: '#3a7a3f', 'Marriott Homes & Villas': '#8c2f2a', Craigslist: '#5a3a8c', '1 Homes': '#55504a', Direct: '#1d1c1a' };

export const active = (b: Booking) => b.status === 'confirmed' || b.status === 'blocked' || b.status === 'hold';
export const dates = (b: Booking) => `${fmt(b.checkin)} to ${fmt(b.checkout)}`;
export const feeOf = (b: Booking) => Math.round(b.total * (b.fee_pct || 0)) / 100;
export const sourceOf = (b: Pick<Booking, 'channel'>, channels: Channel[]) => channels.find(c => c.id === b.channel)?.name ?? 'Direct';

/** What a new or existing stay looks like in the edit window. */
export type Draft = Partial<Booking> & Pick<Booking, 'status' | 'checkin' | 'checkout'>;

/** Shows a short note. With `undo`, the note offers to take the change back. */
export type Say = (text: string, bad?: boolean, undo?: () => void) => void;

export interface ViewProps {
  bookings: Booking[]; channels: Channel[]; settings: Settings; tasks: Task[]; done: Done[];
  edit(b: Draft): void;
  say: Say;
  /** Runs a change, reloads everything, and reports the result. */
  act(f: () => Promise<unknown>, done?: string, undo?: () => Promise<unknown>): Promise<boolean>;
}

export function Badge({ name }: { name: string }) {
  const logo = SITE.logos[name];
  return <span className="bd">{logo ? <img src={logo} alt="" /> : <i style={{ background: HUE[name] ?? '#625d55' }}>{name === 'Direct' ? 'D' : name.split(/[ .]+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</i>}{name}</span>;
}

export function Row({ b, channels, edit }: { b: Booking } & Pick<ViewProps, 'channels' | 'edit'>) {
  return <button className={`row ${b.status} ${active(b) ? '' : 'closed'}`} onClick={() => edit(b)}>
    <b style={{ fontWeight: 500 }}>{b.name || 'No name'}</b><span>{dates(b)}</span>
    <span>{b.status !== 'blocked' && <Badge name={sourceOf(b, channels)} />}</span><span className="tag">{LABEL[b.status]}</span>
    <span>{b.total ? <>{usd(b.total - feeOf(b))} kept<br /><span className="small">{usd(b.total)}, fee {usd(feeOf(b))}</span></> : b.channel ? <span className="small">Add the price</span> : null}</span>
  </button>;
}
