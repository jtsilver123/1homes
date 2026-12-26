'use client';
import Link from 'next/link';
import { OPEN } from '@/lib/phase';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { errorText, fmt, usd } from '@/lib/format';
import { dayOf, read, sentAmount, sentWords, WAYS } from '@/lib/howtopay';
import { we } from '@/lib/voice';
import { inviteText } from '@/lib/messages';
import { owner } from '@/lib/back';
import { guestSees } from '@/lib/talk';
import { Thread } from '../Thread';
import { Signature } from '../Signature';
import { nights, today } from '@/lib/pricing';
import { PROPERTIES, amenitiesOf, propertyOf } from '@/lib/properties';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { GuestStay, MyReview, Settings, Trip } from '@/lib/types';
import { Demo, Footer, Header, Look, Note, Photo } from './Frame';

const long = (d: string) => fmt(d, { weekday: 'long', month: 'long', day: 'numeric', ...(d.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }) });
const Row = ({ t, children }: { t: string; children: ReactNode }) => children ? <div><dt>{t}</dt><dd>{children}</dd></div> : null;

/** The guest's own page, opened from a private link: before, during and after the stay. */
export function Stay({ id }: { id: string }) {
  const [s, setS] = useState<GuestStay | null>(), [error, setError] = useState('');
  const load = useCallback(async () => { try { setS(await store.guestStay(id)); setError(''); } catch (e) { setError(errorText(e)); } }, [id]);
  useEffect(() => { load(); }, [load]);
  // A card payment is confirmed a few seconds after the guest comes back from paying.
  const [back, setBack] = useState(false), [sealed, setSealed] = useState(true);
  useEffect(() => { try { setSealed(!localStorage.getItem('gift-' + id)); } catch {} setBack(new URLSearchParams(location.search).has('paid')); }, [id]);
  const news = useNews(id, s), landed = useRef(false);
  useEffect(() => { if (!landed.current && location.hash === '#write' && document.getElementById('write')) { landed.current = true; setTimeout(() => document.getElementById('write')?.scrollIntoView(), 80); } });
  // Their messages are on screen. An owner looking at the guest's page in their own browser does not count.
  const shown = (letter: string) => { news.read(); if (!s?.said.find(x => x.id === letter)?.read && (store.demo || !owner.here())) store.guestSaw(id, letter).catch(() => {}); };
  // Coming back to the page shows what arrived meanwhile.
  useEffect(() => { const f = () => { if (!document.hidden) store.guestStay(id).then(x => x && setS(x), () => {}); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [id]);
  const paying = s?.status === 'hold' || (back && !!s?.payable);
  useEffect(() => { if (!paying) return; const t = setInterval(load, 4000); return () => clearInterval(t); }, [paying, load]);

  if (error) return <Note title="Your page did not load"><p>{error}</p><button className="btn" onClick={load}>Try again</button></Note>;
  if (s === undefined) return <><Demo /><Header /><main className="wait" aria-busy="true"><p className="vh" role="status">Loading your stay</p></main></>;
  if (!s) return <Note title="This link does not open a stay"><p>Check that the whole link was copied, or reply to {OPEN ? 'the owners’' : 'our'} email.</p><Link className="btn" href="/">Go to the front page</Link></Note>;

  const h = homeOf({ home: s.home } as Settings), days = nights(s.today, s.checkin), n = nights(s.checkin, s.checkout), who = s.name ? `${s.name}, ` : '', page = s.slug ? `/homes/${s.slug}` : '/';
  const past = s.today > s.checkout, here = !past && days <= 0, sure = s.status === 'confirmed', late = s.status === 'request' && s.today > s.checkin, closed = ['declined', 'cancelled', 'expired'].includes(s.status);
  const due = s.total === null ? 0 : s.total - (s.paid ?? 0);
  const say = (t: string) => who ? who + t : t[0].toUpperCase() + t.slice(1);
  const toldAt = sure && due > 0 ? s.said.find(x => !x.ours && sentAmount(x.body) === usd(due))?.at : undefined;
  const [title, text] = (([a, b]: string[]) => [we(a), we(b)])(s.status === 'request' && s.today > s.checkin ? ['These dates have passed', 'The owners did not answer in time. Nothing was charged. You are welcome to choose other dates.']
    : s.status === 'request' ? [OPEN ? 'We sent your request to the owners' : say('we have your request'), `${s.total === null ? 'The owners will reply by email with your price. If your dates are free, they are held for you.' : 'The owners will reply by email. If it is a yes, your dates are held for you.'} Nothing has been charged. If you do not see the email, check your junk folder, or come back to this page any time.`]
    : s.status === 'hold' && s.payable && !back ? ['Your dates are held while you pay', `Pay ${usd(due)} to book them. If you do not, they open up again soon.`]
    : s.status === 'hold' ? ['Finishing your payment', 'This page updates by itself once your payment is through.']
    : s.status === 'conflict' ? s.paid ? ['These dates are no longer free', `We have your payment of ${usd(s.paid)}. The owners will email you about it. You can also write to them.`] : ['There is a problem with these dates', 'The owners will email you about it. You can also write to them.']
    : closed ? s.withdrawn ? ['Your request is cancelled', 'Nothing was charged. You are welcome to choose other dates.'] : s.gift ? ['This stay has been cancelled', `Ask ${s.gift.from} about other dates.`] : s.paid ? ['Your stay is cancelled', `You paid ${usd(s.paid)}. The owners will write to you about your payment.`] : s.status === 'declined' ? ['The owners cannot take these dates', 'Nothing was charged. You are welcome to choose others.'] : s.status === 'expired' ? ['Your booking was not finished', 'We did not receive your payment in time, so the dates are no longer held. You are welcome to try again.'] : ['This stay has been cancelled', 'You are welcome to choose other dates.']
    : s.agreement && !s.agreement.name && !past ? [here ? say('welcome to Cabo') : s.total && due <= 0 ? say('your stay is booked') : say('the owners said yes'), `${here ? '' : 'Your dates are held for you. '}Please read and sign the rental agreement${due > 0 ? ', then you can pay' : s.locked ? '. How to get in then appears here' : ''}.`]
    : s.payable && !here ? [say('the owners said yes'), `Your dates are held for you. The last step is to pay ${usd(due)}${s.pay_by && s.pay_by >= s.today ? ` by ${long(s.pay_by)}` : ''}.`]
    : toldAt && !past && !here ? [s.name ? `Thank you, ${s.name}` : 'Thank you', `You told the owners on ${fmt(dayOf(toldAt), { month: 'long', day: 'numeric' })} that you sent ${usd(due)}. The owners will email you when it has arrived. There is nothing more to do now.`]
    : sure && due > 0 && !past && !here && s.direct ? [say('the owners said yes'), `Your dates are held for you. ${usd(due)} is still to pay.${s.pay_by && s.pay_by >= s.today ? ` Please pay by ${long(s.pay_by)}.` : ''}${s.pay ? ' How to pay is below.' : s.email || s.write ? ' Write to the owners to ask how.' : ' The owners will tell you how.'}`]
    : past ? [say('thank you for staying'), s.share ? 'We hope Cabo was good to you. You are welcome back any time.' : 'We hope Cabo was good to you.']
    : here ? [say('welcome to Cabo'), s.payable ? `Pay ${usd(due)} to finish booking. Everything else you need is below.` : due > 0 && s.direct ? `One thing is left. Your payment of ${usd(due)} is not marked as arrived yet, so how to get in is not showing.${s.guide?.help ? ` Call ${s.guide.help}.` : ' Please write to the owners now.'}` : 'Everything you need is below.']
    : [say(days === 1 ? 'you arrive tomorrow' : `${days} days until Cabo`), `${s.total && due <= 0 ? 'Paid in full, thank you. ' : ''}${h.name} is yours from ${long(s.checkin)}.`]);
  const gift = s.gift && !closed && !past ? s.gift : null;
  if (gift && sealed) return <Look at={h.property}><Demo /><main className="invite"><div className="art"><Photo shot={h.photos.find(p => /terrace/i.test(p.name)) ?? h.photos[0]} alt="" eager /></div><div className="letter"><p className="where">{h.name}</p><h1>{who}this one is on us</h1>{gift.note && <p className="said">{gift.note}</p>}<p className="from">{gift.from}</p><p>{long(s.checkin)} to {long(s.checkout)}. {n} {n === 1 ? 'night' : 'nights'} in Cabo, with nothing to pay.</p><button className="btn" onClick={() => { try { localStorage.setItem('gift-' + id, '1'); } catch {} setSealed(false); scrollTo(0, 0); }}>Open your stay</button></div></main></Look>;
  return <Look at={h.property}>
    <Demo /><Header mark={h.name} />
    <main className="stay">
      <section className="hello"><div className="art"><Photo shot={h.photos.find(p => /terrace/i.test(p.name)) ?? h.photos[0]} alt="" eager /></div><div className="t"><h1 tabIndex={-1}>{title}</h1><p>{text}</p>{news.n > 0 && <p className="s-news" role="status"><b>{news.n === 1 ? we('New message from the owners') : `${news.n} ${we('new messages from the owners')}`}</b><a className="btn" href="#write" onClick={news.read}>Read it</a></p>}{s.agreement && !s.agreement.name && !past && <a className="btn" href="#sign">Read and sign</a>}{s.payable && <Pay id={id} due={due} keeps={s.deposit?.amount} waiting={back} reload={load} />}{s.pay && !past && (toldAt ? <details className="s-pay s-direct"><summary>How to pay, again</summary><Ways text={s.pay} note={`${s.name ? `${s.name}, ` : ''}${fmt(s.checkin)}`} /></details> : <div className="s-pay s-direct"><b>How to pay {usd(due)}</b>{s.no_refund && !s.paid && <p>{we('Once you pay, your stay is non-refundable. If the owners have to cancel, you get everything back.')}</p>}{s.no_refund && !s.paid && s.write && <p>{we('If you would rather not stay,')} <a href="#write">{we('tell the owners')}</a> and you owe nothing.</p>}<Ways text={s.pay} note={`${s.name ? `${s.name}, ` : ''}${fmt(s.checkin)}`} /><p className="small">{we('Check the name shown before you send. Banks often limit how much you can send in a day. If yours does, send it over a few days, then tell the owners once it has all gone. Not sure? Write to the owners first.')}</p><Told id={id} due={due} reload={load} /></div>)}{sure && due > 0 && !s.payable && !s.pay && !(s.agreement && !s.agreement.name) && !past && s.direct && s.email && <a className="btn" href={`mailto:${s.email}?subject=${encodeURIComponent(`Paying for our stay, ${fmt(s.checkin)}`)}`}>{we('Write to the owners')}</a>}{s.slug && ((closed || late) && s.direct && !s.gift ? <Link className="btn" href={`${page}/book`}>See other dates</Link> : past && s.share && !s.again && !s.gift && <Link className="btn" href={`${page}/book`}>Come back</Link>)}</div></section>
      {s.direct && !s.gift && !closed && !past && !late && s.status !== 'conflict' && <Steps s={s} due={due} here={here} />}
      {sure && !past && s.agreement && !s.agreement.name && <Sign key={s.agreement.text} id={id} text={s.agreement.text} who={s.agreement.who ?? ''} reload={load} />}
      {sure && s.deposit?.card === 'needed' && !s.payable && !(s.agreement && !s.agreement.name) && !past && <Keep id={id} amount={s.deposit.amount} reload={load} />}
      {sure && s.deposit?.asked && <section className="s-said"><div className="in"><h2>About your damage deposit</h2><p>{we('The owners asked for')} {usd(s.deposit.asked)}, and wrote:</p><blockquote>{s.deposit.why}</blockquote>{s.deposit.taken === null ? <p>Nothing has been charged. Our team looks at it first. If you see it differently, reply to the email we sent you.</p> : <p>{s.deposit.taken ? `${usd(s.deposit.taken)} was charged to your card.` : 'We looked at it, and nothing was charged.'} {s.deposit.answer}</p>}</div></section>}
      {past && s.again && <section className="s-again"><div className="in"><h2>The same week, next year</h2><p>{long(s.again.in)} to {long(s.again.out)} is open. {we('Ask for it now and it is held once the owners say yes.')}</p><Link className="btn" href={`${page}/book?in=${s.again.in}&out=${s.again.out}&guests=${s.guests}`}>See these dates</Link></div></section>}
      {sure && s.today >= s.checkout && <Words id={id} home={h.name} />}
      <div className="in cols">
        <section><h2>Your stay</h2><dl>
          <Row t="Arrive">{long(s.checkin)}</Row><Row t="Leave">{long(s.checkout)}, {n} {n === 1 ? 'night' : 'nights'}</Row>
          <Row t="Guests">{s.guests}</Row>{!closed && !past && <Row t="Check-in and check-out">{h.arrival}</Row>}
          {gift && <Row t="From">{gift.from}, with nothing to pay</Row>}{(closed || s.status === 'conflict') && !!s.paid && <Row t="You paid">{usd(s.paid)}</Row>}{s.total !== null && !closed && <Row t="Price">{usd(s.total)}{sure && (due <= 0 ? ', paid in full' : s.paid ? `, ${usd(due)} still to pay` : ', not paid yet')}{s.no_refund && '. Non-refundable rate'}</Row>}
          {s.deposit && !closed && <Row t="Damage deposit">{s.deposit.card === 'owner' ? `${usd(s.deposit.amount)}. ${s.status === 'request' ? we('It is arranged once the owners say yes.') : we('The owners arrange this with you directly.')}` : s.deposit.card === 'gone' ? 'Finished. Your card is no longer kept.' : `Up to ${usd(s.deposit.amount)}. ${s.deposit.card === 'saved' ? 'Your card is kept until two weeks after you leave.' : 'Your card is kept for this.'} Nothing is charged unless something is damaged.`}</Row>}
          {s.agreement?.name && <Row t="Rental agreement"><Signature name={s.agreement.name} />Signed by {s.agreement.name} on {signedOn(s.agreement.at!)}<details className="s-terms"><summary>Read it again</summary><p>{s.agreement.text}</p></details><SignedCopy s={s} home={h.name} /></Row>}
        </dl>{s.status === 'request' && !late && <Withdraw id={id} reload={load} />}{sure && !past && <Calendar s={s} name={h.name} />}</section>
        {sure && !past && <section><h2>When you arrive</h2>{s.guide && (s.locked || Object.values(s.guide).some(Boolean)) ? <dl className="guide">
          <Row t="Address">{s.guide.address && <>{s.guide.address}<br /><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.guide.address)}`} target="_blank" rel="noreferrer">Open the map</a></>}</Row>
          <Row t="Getting in">{s.locked ? `This appears here as soon as ${[s.agreement && !s.agreement.name && 'the agreement is signed', due > 0 && 'your stay is paid in full', due <= 0 && s.deposit?.card === 'needed' && 'you add a card for the deposit'].filter(Boolean).join(' and ')}.` : s.guide.entry}</Row><Row t="Wi-Fi">{s.guide.wifi}</Row><Row t="If you need anything">{s.guide.help}</Row><Row t={we('From the owners')}>{s.guide.tips}</Row>
        </dl> : <><p>{s.today < s.opens ? `The address, how to get in and the Wi-Fi appear here on ${long(s.opens)}, a week before you arrive.${s.locked ? ` How to get in also waits until ${s.agreement && !s.agreement.name ? 'you have signed' : due > 0 ? 'your stay is paid' : 'you add a card'}.` : ''}` : we('The owners will send the address and how to get in.')}</p><dl><Row t="Getting here">{h.gettingHere}</Row></dl></>}</section>}
        {sure && !past && <About id={id} s={s} reload={load} />}
        {(s.write || (s.found && s.direct && !past && !closed && due > 0)) && <Write id={id} s={s} due={due} reload={load} shown={shown} />}
        {s.share && <PassOn id={id} home={h.name} from={s.name} />}
        {(closed ? !!s.paid && s.email && !s.write : !past || (s.email && !s.write)) && <section><h2>Good to know</h2><dl>{!past && !closed && <><Row t="Beds">{h.beds}</Row><Row t="In the home">{h.inside}</Row><Row t="What you can use">{amenitiesOf(h)}</Row><Row t="House rules">{h.rules}</Row><Row t="If your plans change">{s.gift ? `Tell ${s.gift.from}. There is nothing to refund.` : s.status === 'request' ? <>You can cancel your request on this page at any time. {s.total === null ? 'You see the cancellation terms with your price, before you pay.' : s.cancellation && <>Once your stay is booked: {we(s.cancellation)}</>}</> : <>{we('To cancel, or for other dates or more guests, write to the owners.')} {s.no_refund && !s.paid && 'Once you have paid: '}{we(s.cancellation)}</>}</Row></>}
          <Row t="Questions">{s.write ? <a href="#write">{we('Write to the owners')}</a> : s.email ? <a href={`mailto:${s.email}?subject=${encodeURIComponent(`Our stay, ${fmt(s.checkin)}`)}`}>{we('Write to the owners')}</a> : null}</Row></dl>{s.slug && !past && !closed && <p><Link className="s-more" href={(p => p && p !== PROPERTIES[0] ? `${p.path}/cabo` : '/cabo')(propertyOf(h.property))}>What to do in Cabo</Link></p>}</section>}
      </div>
      {s.agreement?.name && <article className="s-paper"><h1>{h.name}</h1><div>{s.agreement.text}</div><Signature name={s.agreement.name} /><p>Signed by {s.agreement.name} on {signedOn(s.agreement.at!)}</p></article>}
      <p className="in small">This page is only for you and your group. Anyone with the link can open it.</p>
    </main>
    <Footer mark={h.name} place={h.area} note={(propertyOf(h.property) ?? PROPERTIES[0]).note} email={s.email} />
  </Look>;
}

/** Shows an owner's own words with any https address as a link. */
const linked = (t: string) => t.split(/(https:\/\/[^\s<>"]+)/).map((x, i) => i % 2 ? <a key={i} href={x} target="_blank" rel="noopener noreferrer">{x}</a> : x);

/** Messages from the owners that this browser has not shown yet. There is no guest account, so it is kept here. */
function useNews(id: string, s?: GuestStay | null) {
  const key = 'read-' + id, last = s?.said.find(x => x.ours)?.at ?? '', [seen, setSeen] = useState<string>();
  useEffect(() => { try { setSeen(localStorage.getItem(key) ?? ''); } catch { setSeen(''); } }, [key]);
  const n = seen === undefined || !s?.write ? 0 : s.said.filter(x => x.ours && x.at > seen).length;
  useEffect(() => { if (!n) return; const was = document.title; document.title = `(${n}) ${was}`; return () => { document.title = was; }; }, [n]);
  return { n, read: () => { if (!last) return; try { localStorage.setItem(key, last); } catch {} setSeen(last); } };
}

/** The guest's side of the conversation. Someone who found the home here also learns why to pay here. */
function Write({ id, s, due, reload, shown }: { shown(letter: string): void; id: string; s: GuestStay; due: number; reload(): Promise<void> }) {
  const [text, setText] = useState(''), [team, setTeam] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(''), box = useRef<HTMLTextAreaElement>(null);
  const send = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await store.guestWrite(id, text.trim(), team); setText(''); setTeam(false); setSent(team ? 'Sent to our team. The owners do not see it. We will write to you by email.' : we('Sent. The owners will answer here and by email.')); await reload(); } catch (x) { setError(errorText(x)); }
    setBusy(false);
  };
  return <section className="about" id="write"><h2>{s.write ? 'Messages' : 'Paying for your stay'}</h2>
    <Thread lines={guestSees(s)} them={OPEN ? 'The owners' : 'Your hosts'} teamNote="to our team" shown={shown} react={s.write ? async (x, m) => { try { await store.guestReact(id, x, m); await reload(); } catch (e) { setError(errorText(e)); } } : undefined} />
    {s.write && <form onSubmit={send}><label>{team ? 'Tell our team what happened' : we('Write to the owners')}<textarea ref={box} rows={4} required minLength={2} maxLength={2000} value={text} onChange={e => { setText(e.target.value); setSent(''); }} /></label>
      {team ? <p className="small">Only our team sees this. <button type="button" className="link" onClick={() => setTeam(false)}>Write to the owners instead</button></p> : <p className="small">{s.hidden ? `We pass this on. Phone numbers and email addresses are left out until ${s.found ? 'you have paid' : we('the owners say yes')}.` : we('The owners get an email. The answer shows here, and we email you too.')}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button><p role="status">{sent}</p><p className="err" role="alert">{error}</p></form>}
    {s.found && due > 0 && s.total !== null && <div className="s-safe"><h3>Please pay only on this page</h3><p>You then have a record of what you paid, {s.agreement ? 'the agreement you signed, ' : ''}and our team to help if something goes wrong. We cannot help with money sent any other way.</p>{s.write && <p>If anyone asks you to pay another way, please do not. <button type="button" className="link" onClick={() => { setTeam(true); setSent(''); box.current?.focus(); }}>Tell our team</button></p>}</div>}
  </section>;
}

function About({ id, s, reload }: { id: string; s: GuestStay; reload(): Promise<void> }) {
  const told = !!(s.trip.arriving || s.trip.occasion || s.trip.wishes), [open, setOpen] = useState(!told), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget), t = (k: keyof Trip) => String(d.get(k)).trim();
    if (!told && !t('arriving') && !t('occasion') && !t('wishes')) { setError('Add at least one thing, or leave this for later.'); return; }
    setBusy(true); setError('');
    try { await store.guestNote(id, { arriving: t('arriving'), occasion: t('occasion'), wishes: t('wishes') }); await reload(); setOpen(false); } catch (x) { setError(errorText(x)); }
    setBusy(false);
  };
  return <section className="about"><h2>{we('Tell the owners about your trip')}</h2>
    {open ? <form onSubmit={save}><p>{OPEN ? 'This helps them get ready for you.' : 'This helps us get ready for you.'}</p>
      <label>When do you land?<input name="arriving" maxLength={200} placeholder="Flight number and time" defaultValue={s.trip.arriving} /></label>
      <label>Celebrating anything?<input name="occasion" maxLength={200} defaultValue={s.trip.occasion} /></label>
      <label>What would make it special?<textarea name="wishes" rows={3} maxLength={1000} placeholder="A crib, a quiet table for two, somewhere to surf" defaultValue={s.trip.wishes} /></label>
      <button className="btn" disabled={busy}>{busy ? 'Sending…' : we('Tell the owners')}</button><p className="err" role="alert">{error}</p></form>
      : <div role="status"><p>{told ? OPEN ? 'The owners have this. They will email you if anything cannot be done.' : 'We have this. We will email you if anything cannot be done.' : 'Nothing to add for now.'}</p><dl><Row t="You land">{s.trip.arriving}</Row><Row t="Celebrating">{s.trip.occasion}</Row><Row t="You asked for">{s.trip.wishes}</Row></dl><button className="link" onClick={() => setOpen(true)}>{told ? 'Change this' : 'Add something'}</button></div>}
  </section>;
}

/** After they leave: a few words for the home's page, or the ones they wrote. */
function Words({ id, home }: { id: string; home: string }) {
  const [r, setR] = useState<MyReview | null>(null), [sure, setSure] = useState(false), [gone, setGone] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [mine, setMine] = useState('');
  const load = useCallback(async () => setR(await store.myReview(id)), [id]);
  useEffect(() => { load().catch(() => {}); setMine(new URLSearchParams(location.search).get('mine') ?? (store.demo ? id : '')); }, [load, id]);
  const run = async (f: () => Promise<void>) => { setBusy(true); setError(''); try { await f(); await load(); setSure(false); } catch (e) { setError(errorText(e)); } setBusy(false); };
  const save = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const d = new FormData(e.currentTarget); run(async () => { await store.leaveReview(id, String(d.get('first')), String(d.get('words'))); setGone(false); }); };
  if (!r) return null;
  return <section className="s-said"><div className="in">
    {r.removed ? <><h2>What you wrote</h2><blockquote>{r.words}</blockquote><p>Our team took this down, so other guests do not see it. The reason: {r.removed}</p></>
      : r.words ? <div role="status"><h2>Thank you, {r.first}</h2><blockquote>{r.words}</blockquote><p>This is on the page for {home}, with your first name and the month you stayed.</p>{r.reply && <div className="back"><b>{we('From the owners')}</b><p>{r.reply}</p></div>}
        {!mine ? <p className="small">To take it down, open the link in the email we sent you when you wrote it.</p> : sure ? <p className="s-ask">Take your words down? <button className="link" autoFocus disabled={busy} onClick={() => run(async () => { await store.dropReview(mine); setGone(true); })}>Yes, take them down</button> <button className="link" disabled={busy} onClick={() => setSure(false)}>Keep them</button></p> : <button className="link" onClick={() => setSure(true)}>Take it down</button>}</div>
      : <><h2>How was your stay?</h2>{gone && <p role="status">Your words are down.</p>}<p>A few honest words help the next guest decide.</p><form onSubmit={save}>
        <label>Your first name<input name="first" required maxLength={40} defaultValue={r.first} autoComplete="given-name" /></label>
        <label>What would you tell a friend?<textarea name="words" rows={5} required minLength={10} maxLength={1500} /></label>
        <p className="small">Everyone who visits the page for {home} can read your words, your first name and the month you stayed. Nothing else about you is shown.</p>
        <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Share my words'}</button></form></>}
    <p className="err" role="alert">{error}</p></div></section>;
}

/** An all-day calendar entry, made in the browser. */
function Calendar({ s, name }: { s: GuestStay; name: string }) {
  const save = () => {
    const d = (x: string) => x.replaceAll('-', ''), text = (x: string) => x.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
    const file = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stay//EN', 'BEGIN:VEVENT', `UID:${s.checkin}-${s.checkout}@stay`, `DTSTAMP:${d(s.today)}T000000Z`, `DTSTART;VALUE=DATE:${d(s.checkin)}`, `DTEND;VALUE=DATE:${d(s.checkout)}`, `SUMMARY:${text(name)}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([file], { type: 'text/calendar' })); a.download = 'cabo.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return <button className="link" onClick={save}>Add to my calendar</button>;
}

/** Where things stand, from asking to arriving. */
function Steps({ s, due, here }: { s: GuestStay; due: number; here: boolean }) {
  const sure = s.status === 'confirmed', list: [string, boolean][] = [['You asked', true], [sure ? OPEN ? 'Owners said yes' : 'We said yes' : OPEN ? 'Owners reply' : 'We reply', sure], ...(s.agreement && !s.agreement.name || s.agreement?.name ? [[s.agreement.name ? 'Signed' : 'Sign', !!s.agreement.name] as [string, boolean]] : []), ...(s.total || !sure ? [[sure && due <= 0 ? 'Paid' : 'Payment', sure && due <= 0] as [string, boolean]] : []), ['In Cabo', sure && here]];
  const now = list.findIndex(([, done]) => !done);
  return <ol className="s-steps" aria-label="Where your stay stands">{list.map(([t, done], i) => <li key={t} className={done ? 's-done' : i === now ? 's-now' : ''} aria-current={i === now ? 'step' : undefined}><span>{t}<span className="vh">{done ? ', done' : i === now ? ', next' : ''}</span></span></li>)}</ol>;
}

/** The rental agreement, with their booking filled in. One tap puts their name down as a signature, a second one signs. */
function Sign({ id, text, who, reload }: { id: string; text: string; who: string; reload(): Promise<void> }) {
  const full = (n: string) => /\S\s+\S/.test(n.trim());
  const [name, setName] = useState(who), [typing, setTyping] = useState(!full(who)), [down, setDown] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const put = () => { if (full(name)) { setError(''); setTyping(false); setDown(true); } else { setTyping(true); setError('Please type your full name first.'); } };
  const save = async (e: FormEvent) => { e.preventDefault(); if (!down) return put(); setBusy(true); setError(''); try { await store.sign(id, name, text); await reload(); scrollTo(0, 0); } catch (x) { setError(errorText(x)); } setBusy(false); };
  return <section className="s-said s-sign" id="sign"><div className="in"><h2>Rental agreement</h2><p>{we('This is between you and the owners.')} We have filled in your booking at the top. Please read it, then tap to sign.</p>
    <div className="s-words" tabIndex={0} role="region" aria-label="Rental agreement">{text}</div>
    <form onSubmit={save}>{typing && <label>Your full name<input name="full" value={name} onChange={e => setName(e.target.value)} required maxLength={120} autoComplete="name" /></label>}
      {down ? <><div className="s-line" role="status"><span className="vh">Your signature: </span><Signature name={name.trim()} /><small>{fmt(dayOf(new Date().toISOString()), { month: 'long', day: 'numeric', year: 'numeric' })}</small></div>
        <button type="button" className="link" disabled={busy} onClick={() => { setDown(false); setTyping(true); }}>Change the name</button>
        <p>By pressing “Agree and sign”, you say that you have read this agreement, that you agree to it, and that this is your signature.</p>
        <button className="btn" disabled={busy}>{busy ? 'Signing…' : 'Agree and sign'}</button></>
        : <button className="s-line s-empty">Tap to sign{full(name) && !typing ? ` as ${name.trim()}` : ''}</button>}
      <p className="err" role="alert">{error}</p></form></div></section>;
}

const signedOn = (at: string) => fmt(dayOf(at), { month: 'long', day: 'numeric', year: 'numeric' });
/** What they signed, to keep. Printing shows only the paper at the end of the page (`.s-paper`). */
function SignedCopy({ s, home }: { s: GuestStay; home: string }) {
  const { text, name, at } = s.agreement!;
  const save = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([[home, text.trim(), `Signed by ${name} on ${signedOn(at!)}`, ''].join('\n\n')], { type: 'text/plain;charset=utf-8' })); a.download = 'rental-agreement.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const print = () => { const c = document.documentElement.classList; c.add('s-printing'); addEventListener('afterprint', () => c.remove('s-printing'), { once: true }); window.print(); };
  return <div className="s-keep"><button type="button" className="link" onClick={save}>Save a copy</button><button type="button" className="link" onClick={print}>Print it</button></div>;
}

/** For a guest who did not pay by card here: a card for the deposit, with nothing charged. */
function Keep({ id, amount, reload }: { id: string; amount: number; reload(): Promise<void> }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [back, setBack] = useState(false);
  useEffect(() => { if (!new URLSearchParams(location.search).has('card')) return; setBack(true); const t = setInterval(reload, 4000), stop = setTimeout(() => { clearInterval(t); setBack(false); }, 60000); return () => { clearInterval(t); clearTimeout(stop); }; }, [reload]);
  const go = async () => { setBusy(true); setError(''); try { const url = await store.addCard(id); if (url) { location.href = url; return; } await reload(); } catch (e) { setError(errorText(e)); } setBusy(false); };
  return <section className="s-said"><div className="in"><h2>Damage deposit</h2><p>Please add a card for up to {usd(amount)}. Nothing is charged now, or later unless something is damaged. You are told why first.</p>
    {back ? <p role="status">Saving your card. This page updates by itself.</p> : <button className="btn" disabled={busy} onClick={go}>{busy ? 'One moment…' : 'Add a card'}</button>}<p className="err" role="alert">{error}</p></div></section>;
}

/** Tells the owners to look for the money, so nobody has to write back and forth. */
function Told({ id, due, reload }: { id: string; due: number; reload(): Promise<void> }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const go = async () => { setBusy(true); setError(''); try { await store.guestWrite(id, sentWords(due)); await reload(); scrollTo(0, 0); } catch (e) { setError(errorText(e)); } setBusy(false); };
  return <><button className="btn" disabled={busy} onClick={go}>{busy ? 'One moment…' : `I have sent ${usd(due)}`}</button><p className="err" role="alert">{error}</p></>;
}

/** How to pay, with a button to copy each thing that must be exact. An owner's own words show as they wrote them. */
function Ways({ text, note }: { text: string; note: string }) {
  const [copied, setCopied] = useState(''), f = read(text);
  const Copy = ({ t }: { t: string }) => <button type="button" className="s-copy" aria-label={`Copy ${t}`} onClick={async () => { try { await navigator.clipboard.writeText(t); setCopied(t); } catch { setCopied(''); } }}>{copied === t ? 'Copied' : 'Copy'}</button>;
  return <>{f ? WAYS.filter(w => f[w.id]).map(w => <dl key={w.id}><dt className="s-way">{w.says}</dt>{Object.entries(f[w.id]!).map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{/^https:/.test(v) ? linked(v) : v}</dd>{/^(Send to|Account number|Routing|SWIFT)/.test(l) && <Copy t={v} />}</div>)}</dl>) : <p className="s-own">{linked(text)}</p>}
    <dl><div><dt>Add this note</dt><dd>{note}</dd><Copy t={note} /></div></dl></>;
}

function Pay({ id, due, keeps, waiting, reload }: { keeps?: number; id: string; due: number; waiting: boolean; reload(): Promise<void> }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const go = async () => {
    setBusy(true); setError('');
    try { const url = await store.pay(id); if (url) { location.href = url; return; } await reload(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  return <div className="s-pay">{waiting ? <p role="status">Your payment is on its way. This page updates by itself.</p> : <><button className="btn" disabled={busy} onClick={go}>{busy ? 'One moment…' : `Pay ${usd(due)} by card`}</button><p className="small">{store.demo ? 'In this preview nothing is charged.' : 'You pay on Stripe’s secure page and come straight back here.'}{!!keeps && ` Your card is also kept for damage, up to ${usd(keeps)}. Nothing is charged for that unless something is damaged.`}</p></>}<p className="err" role="alert">{error}</p></div>;
}

function Withdraw({ id, reload }: { id: string; reload(): Promise<void> }) {
  const [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const go = async () => { setBusy(true); try { await store.guestWithdraw(id); await reload(); scrollTo(0, 0); document.querySelector<HTMLElement>('.hello h1')?.focus({ preventScroll: true }); } catch (e) { setError(errorText(e)); setBusy(false); } };
  return <div>{sure ? <p className="s-ask">Cancel your request? <button className="link" autoFocus disabled={busy} onClick={go}>Yes, cancel it</button> <button className="link" disabled={busy} onClick={() => setSure(false)}>Keep my request</button></p> : <button className="link" onClick={() => setSure(true)}>Cancel my request</button>}<p className="err" role="alert">{error}</p></div>;
}

/** A guest who stayed can send a friend a page with both their names on it. */
function PassOn({ id, home, from }: { id: string; home: string; from: string }) {
  const [made, setMade] = useState<{ name: string; sender: string; link: string }>(), [busy, setBusy] = useState(false), [error, setError] = useState(''), [copied, setCopied] = useState(false);
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget), t = (k: string) => String(d.get(k)).trim(); setBusy(true); setError(''); setCopied(false);
    try { const k = await store.passOn(id, t('sender'), t('name')); setMade({ name: t('name'), sender: t('sender'), link: `${location.origin}/invite/${k}` }); } catch (x) { setError(errorText(x)); }
    setBusy(false);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(made!.link); setCopied(true); } catch { setError('The link was not copied. Press and hold it to copy it.'); } };
  const share = async () => { try { await navigator.share({ text: inviteText({ ...made!, home }) }); } catch (e) { if ((e as Error).name !== 'AbortError') copy(); } };
  return <section className="about"><h2>Tell a friend about this home</h2>
    {made ? <div role="status"><p>{made.name}’s page is ready. Send it however you like.</p><p className="s-link">{made.link}</p><div className="s-acts">{'share' in navigator && <button className="btn" onClick={share}>Share</button>}<button className="btn ghost" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button><a className="btn ghost" href={`/invite/${made.link.split('/').pop()}`} target="_blank" rel="noreferrer">See their page</a></div><button className="link" onClick={() => setMade(undefined)}>Make another</button></div>
      : <form onSubmit={save}><p>Make a page to send to a friend. It shows both your names and the home. It does not show your dates or price.</p><label>Your name<input name="sender" required maxLength={80} defaultValue={from} /></label><label>Their first name<input name="name" required maxLength={80} /></label><button className="btn" disabled={busy}>{busy ? 'Making it…' : 'Make the page'}</button></form>}
    <p className="err" role="alert">{error}</p></section>;
}
