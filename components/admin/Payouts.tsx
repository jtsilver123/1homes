import { useEffect, useState, type FormEvent } from 'react';
import { errorText, fmt, usd } from '@/lib/format';
import { paysOwner } from '@/lib/found';
import { sentAmount } from '@/lib/howtopay';
import { ourFee } from '@/lib/money';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { Booking } from '@/lib/types';
import { Bank } from '@/phase2/admin/Bank';
import { CreditCard, useCredit } from '@/phase2/admin/Credit';
import { Arrived } from './Arrived';
import { HowToPay } from './HowToPay';
import { Empty, More, Pill, Sure, dates, day, hasFee, payState, sum, toRefund, type PayState, type ViewProps } from './shared';
import { Yearly } from './Yearly';

const WORD: Record<PayState, string> = { paid: 'Paid', soon: 'Upcoming', ready: 'Ready', bank: 'Waiting for bank', closed: 'Not going ahead', kept: 'Received' };

export function Payouts({ home, me, mine, main, bookings, payouts, channels, letters, act, say, reload, edit }: ViewProps) {
  const rows = bookings.filter(b => b.card_paid > 0).map(b => ({ b, p: payouts.find(p => p.booking === b.id), state: payState(b, home, payouts), ours: ourFee({ total: b.card_paid, our_pct: b.our_pct }) })).reverse(), rank = (s: PayState) => ['ready', 'bank'].indexOf(s) < 0 ? 1 : 0;
  rows.sort((x, y) => rank(x.state) - rank(y.state) || (rank(x.state) ? 0 : x.b.checkin.localeCompare(y.b.checkin))); // what is waiting comes first, earliest on top
  const { ours } = home.data, direct = !!ours && !home.data.payOnline, owed = bookings.filter(b => b.status === 'confirmed' && paysOwner(b, false) && b.total > 0).reverse(), open = rows.filter(r => r.state !== 'paid' && r.state !== 'kept' && r.state !== 'closed'), who = mine ? 'We send you' : 'We send the owner', fee = hasFee(home, rows.map(r => r.b));
  const credit = useCredit(home.id, payouts.length), covers = new Map<string, number>(); let left = credit.left;
  for (const r of [...open].sort((x, y) => x.b.checkin.localeCompare(y.b.checkin))) { const n = Math.min(left, r.ours); covers.set(r.b.id, n); left -= n; } // earliest stay first
  const cover = (b: Booking) => covers.get(b.id) ?? 0;
  const to = mine ? 'your bank' : `the owner of ${homeOf(home.data).name}`;
  const pay = async (b: Booking) => { let sent: number | undefined; if (await act(async () => { await store.payOwner(b.id); sent = (await store.payouts(home.id)).find(p => p.booking === b.id)?.net; })) say(sent === undefined ? `Sent to ${to}.` : `${usd(Number(sent))} sent to ${to}.`); };
  const status = ({ b, p, state }: typeof rows[number]) => (p || state === 'closed') && (b.status === 'cancelled' || b.status === 'declined') ? b.refunded_at ? `Cancelled, and refunded on ${day(b.refunded_at)}` : `${b.name || 'The guest'} paid and the stay was cancelled. ${me.team ? 'Refund them in Stripe if the terms say so.' : 'Ask us about their refund.'}${p ? mine ? ' You have already been paid.' : ' The owner has already been paid.' : ''}` : state === 'kept' ? 'This is in your own Stripe account' : p ? `Paid on ${day(p.created_at)}` : state === 'soon' ? `We send this after the guest arrives on ${fmt(b.checkin)}` : state === 'ready' ? me.team ? 'The guest has arrived. This is ready to send.' : 'We send this to your bank. Nothing for you to do.' : state === 'bank' ? 'The guest has arrived. Connect the bank to be paid' : 'This stay is not confirmed, so no money is sent';
  return <>
    {ours && !home.data.payOnline ? <p className="lead" style={{ marginTop: 28 }}>Guests pay you directly. When the money is in your account, press “It has arrived”.</p> : ours ? <div className="card" style={{ marginTop: 28 }}><h3>Card payments go straight to you</h3><p>They arrive in your own Stripe account, and Stripe sends them to your bank. To change the bank or see each deposit, sign in to Stripe.</p></div> : me.team && !mine ? <p className="lead" style={{ marginTop: 28 }}>{home.payouts_on ? 'The owner’s bank is connected.' : 'The owner’s bank is not connected yet. Only the main owner should do this: they sign in and open Bookings, then Payments.'}</p> : main ? <Bank home={home} act={act} say={say} reload={reload} /> : <p className="lead" style={{ marginTop: 28 }}>{home.payouts_on ? 'The bank is connected. The main owner looks after it.' : 'The bank is not connected yet. The main owner can do that here.'}</p>}
    <HowToPay home={home} say={say} main={main && mine} mine={mine} />
    {direct && <><h2>Stays booked here</h2>{owed.length ? owed.map(b => <article className="card pay" key={b.id}><div className="hd"><h3><button className="link" onClick={() => edit(b)}>{b.name || 'Guest'}</button>, {dates(b)}</h3><Pill kind={b.paid >= b.total ? 'live' : ''}>{b.paid >= b.total ? 'Paid' : letters.some(l => l.booking === b.id && l.from_guest && sentAmount(l.body) === usd(Number(b.total) - Number(b.paid))) ? 'Says they sent it' : 'Not paid yet'}</Pill></div><p>{b.paid >= b.total ? <><b>{usd(b.total)}</b> received</> : <><b>{usd(b.total - b.paid)}</b> still to come</>}</p>{b.paid < b.total && <div className="acts"><Arrived {...{ b, home, act, say }} /></div>}</article>) : <Empty>No stays booked here yet. Once you say yes to one, you see here whether it is paid.</Empty>}</>}
    {(!direct || rows.length > 0) && <><p className="lead">This is money guests paid on this site. Airbnb, Vrbo and other sites pay {mine ? 'you' : 'the owner'} themselves, so those stays are not here.</p>
    {ours ? <div className="st three"><div><b>{usd(sum(rows, r => r.b.card_paid))}</b>guests paid here</div><div><b>{usd(sum(rows, r => r.b.refunded_at ? r.b.card_paid : 0))}</b>sent back to guests</div><div><b>{usd(sum(rows, r => r.state === 'kept' ? r.b.card_paid : 0))}</b>yours, before card fees</div></div> : <div className={`st ${fee ? '' : 'three'}`}>
      <div><b>{usd(sum(rows, r => r.p?.gross ?? (r.b.refunded_at ? 0 : r.b.card_paid)))}</b>guests paid here</div>
      {fee && <div><b>{usd(sum(rows, r => r.p?.our_fee ?? (r.state === 'closed' ? 0 : r.ours - cover(r.b))))}</b>our fee</div>}
      <div><b>{usd(sum(rows, r => r.p?.net ?? 0))}</b>{mine ? 'paid to you' : 'paid to the owner'}</div>
      <div><b>{usd(sum(open, r => r.b.card_paid - r.ours + cover(r.b)))}</b>still to come from us, before card fees</div>
    </div>}
    {!ours && <CreditCard {...credit} bookings={bookings} />}
    <h2>Each stay</h2>
    {rows.length ? rows.map(r => <article className="card pay" key={r.b.id}>
      <div className="hd"><h3><button className="link" onClick={() => edit(r.b)}>{r.b.name || 'Guest'}</button>, {dates(r.b)}</h3><Pill kind={r.state === 'paid' ? 'live' : r.state === 'ready' ? 'good' : r.state === 'closed' ? 'bad' : ''}>{r.state === 'ready' && !me.team ? 'On its way' : WORD[r.state]}</Pill></div>
      {ours ? <p>Guest paid <b>{usd(r.b.card_paid)}</b>{r.state === 'kept' && ', less Stripe’s card fee'}</p> : <details className="sum" open={me.team && r.state === 'ready'}><summary><span>{who} <b>{r.p ? usd(r.p.net) : r.state === 'closed' ? 'nothing yet' : usd(r.b.card_paid - r.ours + cover(r.b))}</b></span><span className="small">See how it adds up</span></summary><dl className={fee ? '' : 'three'}>
        <div><dt>Guest paid</dt><dd>{usd(r.p?.gross ?? r.b.card_paid)}</dd></div>
        <div><dt>Card fee</dt><dd>{r.p ? '− ' + usd(r.p.card_fee) : <span className="small">{r.state === 'closed' ? 'None yet' : 'Taken when we send it'}</span>}</dd></div>
        {fee && <div><dt>Our fee</dt><dd>{r.p ? '− ' + usd(r.p.our_fee) : r.state === 'closed' ? <span className="small">None yet</span> : r.b.sent ? <>None<span className="small">{mine ? 'your own guest' : 'the owner’s own guest'}</span></> : '− ' + usd(r.ours - cover(r.b))}{(r.p?.credit ?? cover(r.b)) > 0 && <><br /><span className="small">{r.p ? '' : 'about '}{usd(Number(r.p?.credit ?? cover(r.b)))} covered by credit</span></>}</dd></div>}
        <div className="net"><dt>{who}</dt><dd>{r.p ? usd(r.p.net) : r.state === 'closed' ? <span className="small">Nothing yet</span> : <>{usd(r.b.card_paid - r.ours + cover(r.b))}<span className="small">less the card fee</span></>}</dd></div>
      </dl></details>}
      {(r.p?.credit ?? cover(r.b)) > 0 && <p className="small">{mine ? 'Your' : 'Their'} credit covers {usd(Number(r.p?.credit ?? cover(r.b)))} of our fee on this stay, so this is more than the amount under Bookings.</p>}
      {Number(r.b.advisor_fee) > 0 && <p className="small">{r.b.advisor_paid ? `The ${usd(Number(r.b.advisor_fee))} commission to ${r.b.advisor?.name} is marked as paid.` : `${mine ? 'You pay' : 'The owner pays'} ${r.b.advisor?.name} a ${usd(Number(r.b.advisor_fee))} commission after the stay, out of this amount.`}</p>}
      <div className="line"><span>{status(r)}</span>{me.team && r.state === 'ready' && <Sure label={mine ? 'Pay out' : 'Pay owner'} say={`${mine ? 'Pay out' : 'Pay owner'} for ${r.b.name || 'this stay'}`} ask={`Send ${usd(r.b.card_paid - r.ours + Math.min(credit.left, r.ours))} to ${to}, less the card fee? That is the ${usd(r.b.card_paid)} paid${r.ours ? `, less our fee of ${usd(r.ours)}${Math.min(credit.left, r.ours) ? `, with ${usd(Math.min(credit.left, r.ours))} of it covered by credit` : ''}` : ''}.${cover(r.b) < Math.min(credit.left, r.ours) ? ' An earlier stay was going to use that credit, so its amount will change.' : ''} It cannot be taken back here.`} yes="Send it" no="Not yet" go={() => pay(r.b)} />}{me.team && toRefund(r.b) && <Sure label="I have refunded them" look="ghost" say={`I have refunded ${r.b.name || 'this guest'}`} ask={`Mark ${usd(r.b.card_paid)} as sent back? Refund it in Stripe first. This only keeps the record.`} yes="Yes, it is refunded" no="Not yet" go={() => act(() => store.update(r.b.id, { refunded_at: new Date().toISOString() }), 'Marked as refunded', () => store.update(r.b.id, { refunded_at: null }))} />}</div>
    </article>) : <Empty>No card payments yet. When a guest pays on this site, you will see it here{!ours && ' with each fee'}.</Empty>}</>}
    <Yearly {...{ home, bookings, payouts, channels, say }} />
  </>;
}
