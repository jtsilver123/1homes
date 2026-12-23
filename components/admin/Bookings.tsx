import { add, nights, today } from '@/lib/pricing';
import { errorText, fmt, usd } from '@/lib/format';
import { store } from '@/lib/store';
import type { Booking, Channel, Status } from '@/lib/types';
import { Badge, Row, active, dates, feeOf, sourceOf, type ViewProps } from './shared';

const sum = (l: Booking[], f: (b: Booking) => number) => l.reduce((n, b) => n + f(b), 0);

export function Bookings({ bookings, channels, edit, act, say }: ViewProps) {
  const t = today(), e90 = add(t, 90);
  const up = bookings.filter(b => active(b) && b.checkout >= t);
  const requests = bookings.filter(b => b.status === 'request' && b.checkin >= t);
  const clashes = bookings.filter(b => b.status === 'conflict');
  const sold = up.filter(b => b.status === 'confirmed'), next = sold.find(b => b.checkin >= t);
  const booked = sum(sold, b => Math.max(0, nights(b.checkin < t ? t : b.checkin, b.checkout > e90 ? e90 : b.checkout)));
  const rest = bookings.filter(b => !up.includes(b) && !requests.includes(b) && !clashes.includes(b)).reverse();
  const set = async (b: Booking, status: Status) => {
    const ok = await act(() => store.update(b.id, { status }), status === 'confirmed' ? 'Approved. The dates are blocked.' : status === 'declined' && b.status === 'request' ? `Declined ${b.name}. Let them know by email.` : 'Dismissed',
      status === 'declined' ? () => store.update(b.id, { status: b.status }) : undefined);
    if (!ok || status !== 'confirmed') return;
    let problem = '';
    try { if (await store.notify(b.id)) { say(`Approved. ${b.name} has a confirmation email.`); return; } } catch (e) { problem = errorText(e); }
    // Not sent: open the stay, where the owner can email the guest themselves.
    edit({ ...b, status });
    say(problem ? `Approved, but the guest was not emailed. ${problem}` : 'Approved. The dates are blocked; now email the guest.', !!problem);
  };
  return <>
    <div className="st">
      <div><b>{next ? fmt(next.checkin) : 'None'}</b>next arrival</div>
      <div><b>{booked} of 90</b>nights booked ahead</div>
      <div><b>{usd(sum(sold, b => b.total - feeOf(b)))}</b>you keep, upcoming</div>
      <div><b>{usd(sum(sold, feeOf))}</b>platform fees, upcoming</div>
    </div>
    {clashes.length > 0 && <><h2>Double booked</h2>{clashes.map(b => <div className="rq bad" key={b.id}>
      <div><h3>{b.name || 'Guest'}, {dates(b)}</h3>From {sourceOf(b, channels)}. These dates overlap another stay. Cancel one with the guest, then dismiss this.</div>
      <div><button className="ghost" onClick={() => edit(b)}>Open</button><button onClick={() => set(b, 'declined')}>Dismiss</button></div>
    </div>)}</>}
    <h2>Waiting for your reply</h2>
    {requests.length ? requests.map(b => <div className="rq" key={b.id}>
      <div><h3>{b.name}, {dates(b)}</h3>{b.guests} guests, {usd(b.total)}{b.message && <><br /><span className="small">“{b.message}”</span></>}</div>
      <div><button className="ghost" onClick={() => edit(b)}>Open</button><button className="ghost" onClick={() => set(b, 'declined')}>Decline</button><button onClick={() => set(b, 'confirmed')}>Approve</button></div>
    </div>) : <p>All caught up. New requests appear here.</p>}
    <div className="mh"><h2>Upcoming</h2><button className="ghost" onClick={() => edit({ status: 'blocked', checkin: '', checkout: '' })}>Block dates</button><button onClick={() => edit({ status: 'confirmed', checkin: '', checkout: '' })}>Add booking</button></div>
    {up.length ? up.map(b => <Row key={b.id} b={b} channels={channels} edit={edit} />) : <p>Nothing booked yet.</p>}
    <Sources sold={sold} channels={channels} />
    {rest.length > 0 && <details style={{ marginTop: 28 }}><summary style={{ padding: '12px 0', cursor: 'pointer' }}>Past and closed ({rest.length})</summary>{rest.map(b => <Row key={b.id} b={b} channels={channels} edit={edit} />)}</details>}
  </>;
}

function Sources({ sold, channels }: { sold: Booking[]; channels: Channel[] }) {
  const by = new Map<string, { stays: number; total: number; fees: number }>();
  for (const b of sold) {
    const n = sourceOf(b, channels), s = by.get(n) ?? { stays: 0, total: 0, fees: 0 };
    by.set(n, { stays: s.stays + 1, total: s.total + b.total, fees: s.fees + feeOf(b) });
  }
  if (!by.size) return null;
  const list = [...by].sort((a, b) => b[1].total - a[1].total), max = Math.max(1, list[0][1].total);
  return <><h2>Where upcoming stays come from</h2><div className="card src">
    {list.map(([n, s]) => <div key={n}><Badge name={n} /><span className="bar"><s style={{ width: `${(s.total - s.fees) / max * 100}%` }} /><u style={{ width: `${s.fees / max * 100}%` }} /></span><span>{s.stays} {s.stays > 1 ? 'stays' : 'stay'}, {usd(s.fees)} in fees</span></div>)}
    <p className="small">Green is what you keep; clay is the platform’s fee. Card processing on direct stays is not included.</p>
  </div></>;
}
