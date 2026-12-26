import { useState } from 'react';
import { add, nights, today } from '@/lib/pricing';
import { errorText, fmt, people, usd } from '@/lib/format';
import { asksPrice } from '@/lib/site';
import { advisorFee, channelFee, kept, ourFee } from '@/lib/money';
import { paysOwner } from '@/lib/found';
import { store } from '@/lib/store';
import type { Booking, Channel, Status } from '@/lib/types';
import { unanswered } from '@/lib/talk';
import { Wrote } from './Messages';
import { Reviews } from './Reviews';
import { Badge, Empty, More, Row, Sure, active, clashesOf, dates, hasFee, keeps, requestsOf, reveal, sourceOf, sum, type ViewProps } from './shared';

export function Bookings(p: ViewProps) {
  const { bookings, channels, home, mine, edit } = p, t = today(), e90 = add(t, 90);
  const up = bookings.filter(b => active(b) && b.checkout >= t), requests = requestsOf(bookings), clashes = clashesOf(bookings);
  const sold = up.filter(b => b.status === 'confirmed'), ours = hasFee(home, sold), next = sold.find(b => b.checkin >= t);
  const booked = sum(sold, b => Math.max(0, nights(b.checkin < t ? t : b.checkin, b.checkout > e90 ? e90 : b.checkout)));
  const [all, setAll] = useState(false), rest = bookings.filter(b => !up.includes(b) && !requests.includes(b) && !clashes.includes(b)).reverse();
  return <>
    <Asks {...p} />
    <div className="mh two"><h2>Upcoming</h2><button className="ghost" onClick={() => edit({ status: 'blocked', checkin: '', checkout: '' })}>{mine ? 'Keep dates for us' : 'Close dates'}</button><button onClick={() => edit({ status: 'confirmed', checkin: '', checkout: '' })}>Add a stay</button></div>
    {up.length ? <div className="rows">{(all ? up : up.slice(0, 5)).map(b => <Row key={b.id} b={b} channels={channels} edit={edit} />)}</div> : <Empty>Nothing booked yet. Every stay will show here, wherever it was booked.</Empty>}
    {up.length > 5 && !all && <p><button className="link" onClick={() => setAll(true)}>See all {up.length}</button></p>}
    {sold.length > 0 && <More title="Totals" hint={`${booked} of the next 90 nights are booked`}>
    <div className="st">
      <div><b>{next ? fmt(next.checkin) : 'None'}</b>next arrival</div>
      <div><b>{booked} of 90</b>nights booked ahead</div>
      <div><b>{usd(sum(sold, kept))}</b>{keeps(mine)}</div>
      <div><b>{usd(sum(sold, b => channelFee(b) + ourFee(b) + advisorFee(b)))}</b>{sum(sold, advisorFee) > 0 ? `fees: ${[`${usd(sum(sold, channelFee))} platforms`, ours && `${usd(sum(sold, ourFee))} ours`, `${usd(sum(sold, advisorFee))} advisors`].filter(Boolean).join(', ')}` : ours ? `fees: ${usd(sum(sold, channelFee))} platforms, ${usd(sum(sold, ourFee))} ours` : 'platform fees'}</div>
    </div>
    <Sources sold={sold} channels={channels} keeps={keeps(mine)} fee={ours} /></More>}
    <Reviews {...p} />
    {rest.length > 0 && <details style={{ marginTop: 28 }}><summary>Past and cancelled ({rest.length})</summary><div className="rows">{rest.map(b => <Row key={b.id} b={b} channels={channels} edit={edit} />)}</div></details>}
  </>;
}

const meet = (a: Booking, b: Booking) => a.checkin < b.checkout && b.checkin < a.checkout;

/** Answers a request and tells the guest. `done` runs once the guest has been emailed or the owner knows they were not. */
const answer = async (b: Booking, status: 'confirmed' | 'declined', { act, say, edit }: Pick<ViewProps, 'act' | 'say' | 'edit'>, done?: () => void, total = Number(b.total)) => {
  // A travel advisor's share follows a price the owner changed. For a partner's link the database does it.
  const price = total === Number(b.total) ? {} : { total, ...b.advisor?.name && !b.partner && Number(b.total) > 0 && { advisor_fee: Math.round(advisorFee(b) * total / Number(b.total) * 100) / 100 } };
  if (!await act(() => store.update(b.id, { status, ...price }, b.status), status === 'confirmed' ? 'Approved. The dates are theirs.' : `Declined ${b.name}.`)) return;
  let problem = '';
  try { if (await store.notify(b.id)) { done?.(); say(status === 'confirmed' ? `Approved. ${b.name} has a confirmation email.${b.message?.includes('?') ? ' If you have not answered their question yet, you can here.' : ''}` : `Declined. ${b.name} has an email.`); if (status === 'confirmed' && b.message?.includes('?')) edit({ ...b, ...price, status, talk: true }); return; } } catch (e) { problem = errorText(e); }
  if (status === 'declined') { done?.(); say(`Declined, but no email was sent${problem ? `. ${problem}` : ', so let them know yourself'}`, !!problem); return; }
  // Not sent: open the stay, where the owner can email the guest themselves.
  edit({ ...b, ...price, status });
  say(problem ? `Approved, but the guest was not emailed. ${problem}` : 'Approved, but no email was sent. ' + (b.hidden ? 'Open the stay and write to them.' : 'Tap “Send the confirmation again”, or tell them yourself.'), !!problem);
};
/** Someone else already has these nights. Nights we kept for this very guest are not in their way. */
const gone = (b: Booking, bookings: Booking[]) => bookings.find(x => x.id !== b.id && (active(x) || (x.status === 'conflict' && x.channel)) && !(x.held && x.invite && x.invite === b.invite) && meet(x, b));
/** A yes with nowhere to pay leaves the guest stuck. */
export const nowhereToPay = async (b: Booking, payOnline?: boolean) => paysOwner(b, payOnline) && Number(b.total) > Number(b.paid) && !await store.guide(b.home).then(g => g.pay.trim(), () => 'unknown');
/** Approve and Decline, on the list and inside the stay itself. */
export function Reply({ b, done, ...p }: { b: Booking; done?(): void } & Pick<ViewProps, 'act' | 'say' | 'edit' | 'bookings' | 'settings' | 'main' | 'go'>) {
  const first = b.name.split(' ')[0] || 'the guest', [stop, setStop] = useState(false), ask = asksPrice(p.settings) && !b.channel, [open, setOpen] = useState(false), [far, setFar] = useState(false), rates = Number(b.total), [total, setTotal] = useState(String(Number(b.total) || '')), n = nights(b.checkin, b.checkout);
  const yes = async () => {
    // One digit too few is easy to type and goes straight to the guest.
    if (ask && !far && rates > 0 && (+total < rates / 2 || +total > rates * 2)) return setFar(true);
    if (await nowhereToPay(b, p.settings.payOnline)) return setStop(true);
    return answer(b, 'confirmed', p, done, ask ? +total : undefined);
  };
  if (stop) return <div className="ask whole" role="alert"><p>{first} would not see how to pay {usd(ask ? +total : Number(b.total))}. {p.main ? 'Add your Zelle or Venmo first. It takes about 2 minutes.' : 'The main owner adds that, under Bookings, then Payments.'}</p><div className="acts">{p.main && <button type="button" onClick={() => { setStop(false); done?.(); p.go('Payouts'); reveal('pay-words'); }}>Add how to pay</button>}<button type="button" className="ghost" onClick={() => answer(b, 'confirmed', p, done, ask ? +total : undefined)}>Say yes anyway</button><button type="button" className="link" onClick={() => setStop(false)}>Not yet</button></div></div>;
  // Inside the stay itself this sits in a form of its own, so the price is sent by a tap or by Enter, never by saving the stay.
  if (open) return <div className="ask whole"><label>Price for the whole stay, $<span className="hint">{Number(b.total) > 0 ? `Your rates come to ${usd(Number(b.total))}. Change it if you like` : 'Type a price'}</span><input type="number" inputMode="decimal" min={1} step="any" autoFocus value={total} onChange={e => { setTotal(e.target.value); setFar(false); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (+total > 0) yes(); } }} /></label>
    <p className="small">{+total > 0 && `About ${usd(Math.round(+total / n))} a night. `}We email {first} this price and how to pay, and hold the dates.</p>{b.message && <p className="small quote">They wrote: “{b.message}”</p>}{far && <p className="err" role="alert">{usd(+total)} is far {+total < rates ? 'below' : 'above'} your rates, which come to {usd(rates)}. Send it anyway?</p>}
    <div className="acts"><button type="button" disabled={!(+total > 0)} onClick={yes}>{far ? `Yes, send ${usd(+total)}` : 'Say yes and send the price'}</button><button type="button" className="ghost" onClick={() => setOpen(false)}>Not yet</button></div></div>;
  return <><Sure label="Decline" look="ghost" say={`Decline ${b.name}`} ask={`Decline and email ${first}?`} yes="Yes, decline" no="Not yet" go={() => answer(b, 'declined', p, done)} />{!gone(b, p.bookings) && ask && <button type="button" onClick={() => setOpen(true)}>Set price and say yes</button>}{!gone(b, p.bookings) && !ask && <Sure label="Approve" look="" say={`Approve ${b.name}`} ask={`Approve and email ${first}?`} yes="Yes, approve" no="Not yet" go={yes} />}</>;
}

/** Requests and double bookings: whatever is waiting on a decision. Nothing at all when there are none. */
export function Asks(p: ViewProps) {
  const { bookings, channels, mine, edit, act, say, settings, main, go, letters } = p;
  const requests = requestsOf(bookings), clashes = clashesOf(bookings), first = (b: Booking) => b.name.split(' ')[0] || 'the guest';
  const others = (b: Booking) => requests.filter(x => x !== b && meet(x, b));
  const settle = (b: Booking, status: Status) => act(() => store.update(b.id, { status }, b.status), status === 'confirmed' ? 'Kept. This stay is confirmed.' : 'Done. This stay is off your calendar.', () => store.update(b.id, { status: b.status }));
  return <>
    {clashes.length > 0 && <><h2>Double booked</h2>{clashes.map(b => <div className="rq bad" key={b.id}>
      <div><h3>{b.name || 'Guest'}, {dates(b)}</h3>From {sourceOf(b, channels)}. {gone(b, bookings) ? `${gone(b, bookings)!.name || 'Another guest'} already has some of these nights, so only one can stay. Cancel one of them where it was booked, then come back here.` : 'Nothing else is on these nights now, so you can keep this stay.'}</div>
      <div><button className="ghost" onClick={() => edit(b)}>Open</button><Sure label="I cancelled this one" look={gone(b, bookings) ? '' : 'ghost'} say={`I cancelled ${b.name || 'this stay'}`} ask="Take it off your calendar?" yes="Yes, take it off" no="Not yet" go={() => settle(b, 'declined')} />{!gone(b, bookings) && <button onClick={() => settle(b, 'confirmed')}>Keep this stay</button>}</div>
    </div>)}</>}
    {requests.length > 0 && <><h2>Waiting for your reply</h2>{requests.map(b => <div className="rq" key={b.id}>
      <div><h3>{b.name}, {dates(b)}</h3>{people(b.guests)}, {asksPrice(settings) ? `${usd(b.total)} by your rates` : usd(b.total)}{b.no_refund && ', non-refundable'}{b.phone && <><br /><a href={`tel:${b.phone.replace(/[^\d+]/g, '')}`}>{b.phone}</a></>}{kept(b) !== Number(b.total) && `. ${mine ? 'You keep' : 'Owner keeps'} ${usd(kept(b))}`}{b.message && <><br /><span className="small">“{b.message}”</span></>}{unanswered(letters, b.id)[0] && <><br /><b className="small">New message:</b> <span className="small quote">“{unanswered(letters, b.id)[0].body}”</span></>}{(b.advisor?.name || b.partner) && <><br /><span className="small">Through {b.advisor?.name ? [b.advisor.name, b.advisor.agency].filter(Boolean).join(', ') : `${b.partner_name || 'a partner'}’s link`}{advisorFee(b) > 0 && `. Commission ${usd(advisorFee(b))}`}</span></>}{gone(b, bookings) ? <><br /><b className="small err">These dates are now taken, so it can only be declined.</b></> : others(b).length > 0 && <><br /><b className="small">Overlaps with {others(b).map(x => `${first(x)}’s request`).join(' and ')}. You can approve only one.</b></>}</div>
      <div><button className="ghost" onClick={() => edit(b)}>{b.message || unanswered(letters, b.id).length ? 'Reply' : 'Open'}</button><Reply {...{ b, act, say, edit, bookings, settings, main, go }} /></div>
    </div>)}</>}
    <Wrote {...p} asking={requests.map(b => b.id)} />
  </>;
}

function Sources({ sold, channels, keeps, fee }: { sold: Booking[]; channels: Channel[]; keeps: string; fee: boolean }) {
  const by = new Map<string, Booking[]>();
  for (const b of sold) { const n = sourceOf(b, channels); by.set(n, [...by.get(n) ?? [], b]); }
  if (!by.size) return null;
  const list = [...by].map(([name, l]) => ({ name, n: l.length, total: sum(l, b => b.total), kept: sum(l, kept), platform: sum(l, channelFee), ours: sum(l, ourFee) })).sort((a, b) => b.total - a.total), max = Math.max(1, list[0].total);
  const w = (n: number) => ({ width: `${n / max * 100}%` });
  return <><h3>Where they were booked</h3><div className="src">
    {list.map(s => <div key={s.name}><Badge name={s.name} /><span className="bar" aria-hidden="true"><s style={w(s.kept)} /><u style={w(s.platform)} /><em style={w(s.ours)} /></span><span>{s.n} {s.n > 1 ? 'stays' : 'stay'}, {usd(s.kept)} kept</span></div>)}
    <p className="small key"><span><i className="k1" />{keeps[0].toUpperCase() + keeps.slice(1)}</span><span><i className="k2" />Platform fee</span>{fee && <span><i className="k3" />Our fee</span>}</p>
    <p className="small">Card fees on stays paid here are not included.</p>
  </div></>;
}
