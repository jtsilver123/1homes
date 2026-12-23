import { useEffect, useState, type FormEvent } from 'react';
import { errorText, fmt, usd } from '@/lib/format';
import { ourFee } from '@/lib/money';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { Booking } from '@/lib/types';
import { Bank } from './Bank';
import { CreditCard, useCredit } from './Credit';
import { Empty, More, Pill, Sure, dates, day, hasFee, payState, sum, toRefund, type PayState, type ViewProps } from './shared';
import { Yearly } from './Yearly';

const WORD: Record<PayState, string> = { paid: 'Paid', soon: 'Upcoming', ready: 'Ready', bank: 'Waiting for bank', closed: 'Not going ahead' };

export function Payouts({ home, me, mine, main, bookings, payouts, channels, act, say, reload, edit }: ViewProps) {
  const rows = bookings.filter(b => b.card_paid > 0).map(b => ({ b, p: payouts.find(p => p.booking === b.id), state: payState(b, home, payouts), ours: ourFee({ total: b.card_paid, our_pct: b.our_pct }) })).reverse(), rank = (s: PayState) => ['ready', 'bank'].indexOf(s) < 0 ? 1 : 0;
  rows.sort((x, y) => rank(x.state) - rank(y.state) || (rank(x.state) ? 0 : x.b.checkin.localeCompare(y.b.checkin))); // what is waiting comes first, earliest on top
  const open = rows.filter(r => r.state !== 'paid' && r.state !== 'closed'), who = mine ? 'We send you' : 'We send the owner', fee = hasFee(home, rows.map(r => r.b));
  const credit = useCredit(home.id, payouts.length), covers = new Map<string, number>(); let left = credit.left;
  for (const r of [...open].sort((x, y) => x.b.checkin.localeCompare(y.b.checkin))) { const n = Math.min(left, r.ours); covers.set(r.b.id, n); left -= n; } // earliest stay first
  const cover = (b: Booking) => covers.get(b.id) ?? 0;
  const to = mine ? 'your bank' : `the owner of ${homeOf(home.data).name}`;
  const pay = async (b: Booking) => { let sent: number | undefined; if (await act(async () => { await store.payOwner(b.id); sent = (await store.payouts(home.id)).find(p => p.booking === b.id)?.net; })) say(sent === undefined ? `Sent to ${to}.` : `${usd(Number(sent))} sent to ${to}.`); };
  const status = ({ b, p, state }: typeof rows[number]) => (p || state === 'closed') && (b.status === 'cancelled' || b.status === 'declined') ? b.refunded_at ? `Cancelled, and refunded on ${day(b.refunded_at)}` : `${b.name || 'The guest'} paid and the stay was cancelled. ${me.team ? 'Refund them in Stripe if the terms say so.' : 'Ask us about their refund.'}${p ? mine ? ' You have already been paid.' : ' The owner has already been paid.' : ''}` : p ? `Paid on ${day(p.created_at)}` : state === 'soon' ? `We send this after the guest arrives on ${fmt(b.checkin)}` : state === 'ready' ? me.team ? 'The guest has arrived. This is ready to send.' : 'We send this to your bank. Nothing for you to do.' : state === 'bank' ? 'The guest has arrived. Connect the bank to be paid' : 'This stay is not confirmed, so no money is sent';
  return <>
    {me.team && !mine ? <p className="lead" style={{ marginTop: 28 }}>{home.payouts_on ? 'The owner’s bank is connected.' : 'The owner’s bank is not connected yet. Only the main owner should do this: they sign in and open Money, then Payments.'}</p> : main ? <Bank home={home} act={act} say={say} reload={reload} /> : <p className="lead" style={{ marginTop: 28 }}>{home.payouts_on ? 'The bank is connected. The main owner looks after it.' : 'The bank is not connected yet. The main owner can do that here.'}</p>}
    <Direct home={home} say={say} main={main && mine} mine={mine} />
    <p className="lead">This is money guests paid on this site. Airbnb, Vrbo and other sites pay {mine ? 'you' : 'the owner'} themselves, so those stays are not here.</p>
    <div className={`st ${fee ? '' : 'three'}`}>
      <div><b>{usd(sum(rows, r => r.p?.gross ?? (r.b.refunded_at ? 0 : r.b.card_paid)))}</b>guests paid here</div>
      {fee && <div><b>{usd(sum(rows, r => r.p?.our_fee ?? (r.state === 'closed' ? 0 : r.ours - cover(r.b))))}</b>our fee</div>}
      <div><b>{usd(sum(rows, r => r.p?.net ?? 0))}</b>{mine ? 'paid to you' : 'paid to the owner'}</div>
      <div><b>{usd(sum(open, r => r.b.card_paid - r.ours + cover(r.b)))}</b>still to come from us, before card fees</div>
    </div>
    <CreditCard {...credit} bookings={bookings} />
    <h2>Each stay</h2>
    {rows.length ? rows.map(r => <article className="card pay" key={r.b.id}>
      <div className="hd"><h3><button className="link" onClick={() => edit(r.b)}>{r.b.name || 'Guest'}</button>, {dates(r.b)}</h3><Pill kind={r.state === 'paid' ? 'live' : r.state === 'ready' ? 'good' : r.state === 'closed' ? 'bad' : ''}>{r.state === 'ready' && !me.team ? 'On its way' : WORD[r.state]}</Pill></div>
      <details className="sum" open={me.team && r.state === 'ready'}><summary><span>{who} <b>{r.p ? usd(r.p.net) : r.state === 'closed' ? 'nothing yet' : usd(r.b.card_paid - r.ours + cover(r.b))}</b></span><span className="small">See how it adds up</span></summary><dl className={fee ? '' : 'three'}>
        <div><dt>Guest paid</dt><dd>{usd(r.p?.gross ?? r.b.card_paid)}</dd></div>
        <div><dt>Card fee</dt><dd>{r.p ? '− ' + usd(r.p.card_fee) : <span className="small">{r.state === 'closed' ? 'None yet' : 'Taken when we send it'}</span>}</dd></div>
        {fee && <div><dt>Our fee</dt><dd>{r.p ? '− ' + usd(r.p.our_fee) : r.state === 'closed' ? <span className="small">None yet</span> : r.b.sent ? <>None<span className="small">{mine ? 'your own guest' : 'the owner’s own guest'}</span></> : '− ' + usd(r.ours - cover(r.b))}{(r.p?.credit ?? cover(r.b)) > 0 && <><br /><span className="small">{r.p ? '' : 'about '}{usd(Number(r.p?.credit ?? cover(r.b)))} covered by credit</span></>}</dd></div>}
        <div className="net"><dt>{who}</dt><dd>{r.p ? usd(r.p.net) : r.state === 'closed' ? <span className="small">Nothing yet</span> : <>{usd(r.b.card_paid - r.ours + cover(r.b))}<span className="small">less the card fee</span></>}</dd></div>
      </dl></details>
      {(r.p?.credit ?? cover(r.b)) > 0 && <p className="small">{mine ? 'Your' : 'Their'} credit covers {usd(Number(r.p?.credit ?? cover(r.b)))} of our fee on this stay, so this is more than the amount under Stays.</p>}
      {Number(r.b.advisor_fee) > 0 && <p className="small">{r.b.advisor_paid ? `The ${usd(Number(r.b.advisor_fee))} commission to ${r.b.advisor?.name} is marked as paid.` : `${mine ? 'You pay' : 'The owner pays'} ${r.b.advisor?.name} a ${usd(Number(r.b.advisor_fee))} commission after the stay, out of this amount.`}</p>}
      <div className="line"><span>{status(r)}</span>{me.team && r.state === 'ready' && <Sure label={mine ? 'Pay out' : 'Pay owner'} say={`${mine ? 'Pay out' : 'Pay owner'} for ${r.b.name || 'this stay'}`} ask={`Send ${usd(r.b.card_paid - r.ours + Math.min(credit.left, r.ours))} to ${to}, less the card fee? That is the ${usd(r.b.card_paid)} paid${r.ours ? `, less our fee of ${usd(r.ours)}${Math.min(credit.left, r.ours) ? `, with ${usd(Math.min(credit.left, r.ours))} of it covered by credit` : ''}` : ''}.${cover(r.b) < Math.min(credit.left, r.ours) ? ' An earlier stay was going to use that credit, so its amount will change.' : ''} It cannot be taken back here.`} yes="Send it" no="Not yet" go={() => pay(r.b)} />}{me.team && toRefund(r.b) && <Sure label="I have refunded them" look="ghost" say={`I have refunded ${r.b.name || 'this guest'}`} ask={`Mark ${usd(r.b.card_paid)} as sent back? Refund it in Stripe first. This only keeps the record.`} yes="Yes, it is refunded" no="Not yet" go={() => act(() => store.update(r.b.id, { refunded_at: new Date().toISOString() }), 'Marked as refunded', () => store.update(r.b.id, { refunded_at: null }))} />}</div>
    </article>) : <Empty>No card payments yet. When a guest pays on this site, you will see it here with each fee.</Empty>}
    <Yearly {...{ home, bookings, payouts, channels, say }} />
  </>;
}

/** How an owner's own guests pay them. That money never comes through us, so this is only words on the guest's page. */
function Direct({ home, say, main, mine }: Pick<ViewProps, 'home' | 'say' | 'mine'> & { main: boolean }) {
  const [was, setWas] = useState<string>(), [text, setText] = useState(''), [busy, setBusy] = useState(false), whose = mine ? 'you' : 'the owner';
  useEffect(() => { setWas(undefined); store.guide(home.id).then(g => { setWas(g.pay); setText(g.pay); }, () => {}); }, [home.id]);
  if (was === undefined) return null;
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await store.saveGuide(home.id, { pay: text.trim() }); setWas(text.trim()); say(text.trim() ? 'Saved. Your own guests see it once you say yes to their stay.' : 'Saved. Your own guests will be told to write to you.'); } catch (x) { say(errorText(x), true); }
    setBusy(false);
  };
  return <More id="pay-words" title={`How ${mine ? 'your' : 'the owner’s'} own guests pay`} hint={was ? `They pay ${whose} directly` : 'Not written yet'}>
    <p>Guests {mine ? 'you send' : 'the owner sends'} pay {whose} directly, and we take nothing. Guests who find the home here pay by card.</p>
    {main ? <form className="stack" style={{ marginTop: 12 }} onSubmit={save}><label>Tell them how to pay you<span className="hint">Only your own guests see this, after you say yes to their stay</span><textarea rows={4} maxLength={600} placeholder="Bank transfer or Zelle, and the name to send it to" value={text} onChange={e => setText(e.target.value)} /></label>
      <p className="small">When the money arrives, open the stay and fill in Paid. Their page then shows how to get in.</p>
      <div className="acts"><button disabled={busy || text.trim() === was}>{busy ? 'Saving…' : 'Save'}</button></div></form>
      : was ? <p style={{ whiteSpace: 'pre-wrap', marginTop: 12 }}>{was}</p> : <p className="small">Only the main owner can write this.</p>}
  </More>;
}
