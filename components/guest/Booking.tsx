'use client';
import Link from 'next/link';
import { NO_REFUND, asksPrice, homeOf, sampleNote, termsOf } from '@/lib/site';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { agreed } from '@/lib/agreement';
import { dated, errorText, fmt, people, usd } from '@/lib/format';
import { add, addMonths, nights, overlaps, quote, season, today } from '@/lib/pricing';
import { OPEN } from '@/lib/phase';
import { we } from '@/lib/voice';
import { advising, invited, ownLink, partnered } from '@/lib/invite';
import { store } from '@/lib/store';
import type { Advisor, Settings } from '@/lib/types';
import { Done } from './Done';
import { readStay } from './Browse';
import { Tip } from '@/components/Tip';
import { fromRate, useHome, useSiteData } from './SiteData';
import { Turnstile } from './Turnstile';

const EMPTY = { name: '', email: '', phone: '', message: '' };
const ASK = ['You send your dates. Nothing is charged.', 'You get a private page where you can check your request.', OPEN ? 'The owners reply by email. If they say yes, your dates are held for you.' : 'We reply by email. If it is a yes, your dates are held for you.'], CARD = 'Then you pay by card on your private page.', DIRECT = OPEN ? 'Then you pay the owners directly. Your private page says how.' : 'Then you pay us directly, such as by Zelle or Venmo. Your private page says how. We do not take cards yet.', EITHER = we('Then you pay, by card or directly to the owners. Your private page says how.');
const QUOTED = [...ASK.slice(0, 2), we('The owners reply by email with your price. If your dates are free, they are held for you.')];
const PAY = ['You pay by card on the next page.', 'Your stay is confirmed as soon as your payment goes through.', 'You get a private page with everything for your stay.'];
// With a live agreement, signing is a step of its own: before paying, or after it where cards are taken straight away.
const SIGN = 'You read and sign the rental agreement on your private page.', SIGN_LAST = 'You read and sign the rental agreement there. How to get in shows only once it is signed.';
const Line = ({ l, v, c = '' }: { l: string; v: string; c?: string }) => <div className={`ln ${c}`}><span>{l}</span><span>{v}</span></div>;

/** The owner's own prices through the year, next season first. A tap opens that month above. */
function Year({ S, go }: { S: Settings; go(day: string): void }) {
  const now = today(), y = +now.slice(0, 4), last = add(now, S.maxAdvanceDays), on = (y: number, md: string) => `${y}-${md}`;
  const rows = S.seasons.map(s => { const cross = s.from > s.to, live = season(S, now)?.name === s.name, from = live ? now : on(now.slice(5) > s.from ? y + 1 : y, s.from); return { ...s, day: from, dates: `${fmt(on(y, s.from))} to ${fmt(on(cross ? y + 1 : y, s.to))}` }; }).filter(s => s.day <= last).sort((a, b) => a.day < b.day ? -1 : 1);
  return <div className="g-year"><h3>Prices through the year</h3><p className="small">For one night. Tap one to see its dates.</p><ul>{rows.map(s => <li key={s.name}><button type="button" onClick={() => go(s.day)}><span><b>{s.name}</b><small>{s.dates}</small></span><span><b>{usd(s.rate)}</b><small>{Math.max(S.minNights, s.minNights)} nights or more</small></span></button></li>)}
    <li><div><span><b>All other dates</b></span><span><b>{usd(S.baseRate)}</b><small>{S.minNights} nights or more</small></span></div></li></ul></div>;
}

/** Who they are dealing with and how to stay safe, beside the form. Say only what is built. */
function Trust({ S, card, slug, cabo, subject }: { /** They pay by card as they book. */ card: boolean; S: Settings; slug: string; cabo: string; subject: string }) {
  const h = homeOf(S), hosts = h.hosts?.trim().split(/\n+/)[0], write = S.contactEmail && <a href={`mailto:${S.contactEmail}?subject=${encodeURIComponent(subject)}`}>{we('Write to the owners')}</a>, check = <Link href={`${cabo}/renting-from-an-owner`}>what to check when you rent from an owner</Link>;
  return <section className="g-trust" aria-labelledby="g-trust">
    <div className="g-host">{hosts && h.hostPhoto && <img src={h.hostPhoto} alt="Your hosts" loading="lazy" decoding="async" />}<div><h3 id="g-trust">{we('You book with the owners')}</h3>{hosts ? <><p className="g-short">{hosts}</p><Link href={`/homes/${slug}#hosts`}>{h.hostsTitle || 'Meet your hosts'}</Link></> : <p>This home is rented to you by the people who own it.</p>}</div></div>
    <ul>
      <li><b>You have it in writing</b><span>{we('Your private page keeps the price, the terms and your messages with the owners')}{agreed(S) && ', and the agreement you sign'}.</span></li>
      <li><b>{card ? 'Pay only on this site' : 'Pay only as that page says'}</b><span>{we('If anyone asks you to pay another way, please do not. Write to the owners first.')}</span></li>
      <li><b>Ask before you send money</b><span>{write ? <>{write} with any question, or read {check}.</> : <>Read {check}.</>}</span></li>
    </ul></section>;
}

export function Booking({ cabo }: { /** Where this side's guides are. */ cabo: string }) {
  const { id: home, slug, settings: S, blocks: all, failed, refresh } = useSiteData(), { name } = useHome(), DRAFT = 'draft-' + home;
  const [month, setMonth] = useState(''); // set in the browser, so a page built last week still opens on this month
  const [a, setA] = useState(''), [b, setB] = useState(''), [guests, setGuests] = useState(2), [who, setWho] = useState(EMPTY);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState<ReactNode>(null);
  const [over, setOver] = useState(''), [hint, setHint] = useState({ on: '', text: '' }), result = useRef<HTMLDivElement>(null), title = useRef<HTMLHeadingElement>(null), named = useRef<HTMLInputElement>(null), grid = useRef<HTMLDivElement>(null);
  const [kept, setKept] = useState<ReturnType<typeof invited.kept>>(null), [advisor, setAdvisor] = useState<Advisor>(), [partner, setPartner] = useState<ReturnType<typeof partnered.get>>(), [own, setOwn] = useState(false), [asked, setAsked] = useState(false), [firm, setFirm] = useState(false);
  // An owner's own guest pays the owner, so they always ask first.
  const share = (partner && advisor?.pct) ?? S.advisorPct ?? 0;
  useEffect(() => { setOwn(ownLink.from(slug) || !!invited.kept(slug)); setAsked(!!invited.get()); setKept(invited.kept(slug)); setAdvisor(advising.get()); setPartner(partnered.get(slug)); }, [slug]);
  // Dates kept for this guest look taken to everyone else.
  const blocks = useMemo(() => kept?.until ? all.filter(x => x.start !== kept.in || x.end !== kept.out) : all, [all, kept]);
  const [token, setToken] = useState(''), [attempt, setAttempt] = useState(0), [slow, setSlow] = useState('');
  const passed = useCallback((t: string) => { setToken(t); if (t) setSlow(''); }, []), slowly = useCallback(() => setSlow('The security check is taking a while. If you see a box above, tap it. If not, refresh the page. Your dates and details are saved.'), []);
  const checkFailed = useCallback(() => setError('The security check did not load. Please refresh the page. Your dates and details are saved.'), []);

  // Dates chosen on the list of homes, or a half-finished request, for example after coming back from the payment page.
  useEffect(() => {
    // Open on the first month with a free stay in it.
    let start = today();
    for (let i = invited.kept(slug) ? 0 : S.notice ?? 0; i < 366; i++) { const d = add(today(), i); if (!overlaps(d, add(d, S.minNights), blocks)) { start = d; break; } }
    try {
      const d = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null');
      if (d && (!d.a || d.a >= today())) { setA(d.a); setB(d.b); setGuests(Math.min(d.guests, S.maxGuests)); setWho({ ...EMPTY, ...d.who }); start = d.a || start; }
    } catch {}
    const s = readStay();
    if (s.a) { setA(s.a); setB(s.b); start = s.a; }
    if (s.guests) setGuests(Math.min(s.guests, S.maxGuests));
    if (location.search) history.replaceState(history.state, '', location.pathname + location.hash); // so a reload keeps later changes
    setMonth(start.slice(0, 7) + '-01');
  }, [DRAFT]); // once per home, not again when availability refreshes
  useEffect(() => { if (month) try { sessionStorage.setItem(DRAFT, JSON.stringify({ a, b, guests, who })); } catch {} }, [DRAFT, month, a, b, guests, who]);
  // The form is taller than the thank-you, so bring that into view once it is drawn.
  useEffect(() => { if (done) { result.current?.focus({ preventScroll: true }); result.current?.scrollIntoView({ block: 'center' }); } }, [done]);
  // Someone else took the dates while this visitor was choosing.
  useEffect(() => { if (a && b && overlaps(a, b, blocks)) { setA(''); setB(''); setHint({ on: '', text: 'Those dates have just been taken. Please choose others.' }); } }, [a, b, blocks]);

  const priced = !asksPrice(S); // otherwise the owner sends a price with their yes, and none is sent to this page
  const soon = S.sample && !store.demo; // the database refuses requests until the prices are real
  const least = (d: string) => Math.max(S.minNights, season(S, d)?.minNights ?? 0);
  const ready = !failed && !!month, now = today(), last = add(now, S.maxAdvanceDays), first = add(now, S.notice ?? 0), from0 = kept && kept.in >= now && kept.in < first ? kept.in : first; // dates an owner chose for this guest need no notice
  const theirs = !!kept && a === kept.in && b === kept.out; // exactly the dates the owner chose for them
  const q = a && b ? quote(S, a, b, guests, now, theirs ? { rate: kept!.rate } : undefined) : null, flex = q && q.error === undefined ? q : null;
  // The owner may offer a lower price to a guest who gives up their refund. Never on a rate the owner set for them.
  const less = flex && S.noRefund && !(theirs && kept!.rate) ? quote(S, a, b, guests, now, theirs ? {} : undefined, true) : null, final = less && less.error === undefined ? less : null, good = firm && final ? final : flex;
  // Still choosing the day to leave, also after a stay that was too short.
  const picking = !!a && !good, stop = picking ? blocks.map(x => x.start).filter(s => s > a).sort()[0] : undefined;
  // While choosing a departure, show the stay it would make.
  const canLeave = (d: string) => picking && d > a && (!stop || d <= stop) && d <= last; // a taken night is still a fine morning to leave
  const end = canLeave(over) ? over : b, trying = !!end && end !== b;
  const count = (n: number) => `${n} ${n === 1 ? 'night' : 'nights'}`;
  const from = q && !good ? Array.from({ length: 30 }, (_, i) => add(a, i + 1)).find(d => canLeave(d) && quote(S, a, d, guests, now).error === undefined) : undefined;
  // The dates the owner chose for them, unless someone has booked those since.
  const gone = !!kept && overlaps(kept.in, kept.out, blocks), room = a && stop ? nights(a, stop) : 0;
  // The one button on the page before there are dates: it takes them to the first day they can tap.
  const choose = () => { const first = grid.current?.querySelector<HTMLButtonElement>('button:not(:disabled)'); first?.focus({ preventScroll: true }); title.current?.scrollIntoView({ block: 'center' }); grid.current?.parentElement?.animate([{ boxShadow: '0 0 0 3px var(--ink)' }, { boxShadow: '0 0 0 3px var(--ink)', offset: .7 }, { boxShadow: '0 0 0 3px transparent' }], 1600); };
  const pick = (d: string) => {
    if (done) setDone(null); // asking for a second stay
    if (picking && d > a && stop && d > stop && hint.on !== d) { setB(''); setHint({ on: d, text: `Some nights before ${fmt(d)} are taken. Leave by ${fmt(stop)}, or tap ${fmt(d)} again to arrive that day.` }); return; }
    setHint({ on: '', text: '' });
    if (picking && d > a && canLeave(d)) setB(d); else { setA(d); setB(''); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const r = await store.request({ home, checkin: a, checkout: b, guests, ...who, ...(ownLink.from(slug) && { sent: true }), ...(advisor && { advisor: { name: advisor.name, agency: advisor.agency } }), ...(partner && { partner: partner.key }), ...(firm && final && { noRefund: true }) }, token);
      if (r.url) { location.href = r.url; return; }
      setDone(<><h3>{OPEN ? 'We sent your request to the owners' : 'Thank you. We have your request.'}</h3><p>{name}, {dated(a)} to {dated(b)}, {people(guests)}{r.total ? `, ${usd(r.total)}` : ''}. {store.demo ? <>In this preview it goes to the <Link href="/admin">owner side</Link> in this browser.</> : `${we('The owners will reply')} to ${who.email}.`}</p><p>Nothing has been charged. {we(priced ? 'If the owners say yes, your dates are held for you.' : 'If your dates are free, the owners send you the price and hold them for you.')}</p>{r.key && <><Link className="btn" href={`/stay/${r.key}`}>{advisor ? 'Open their stay page' : 'Open your stay page'}</Link><p className="small">{advisor ? 'Pass this page on to your client when you are ready. It shows the price, and not your commission.' : 'Everything for your stay will be there.'} Keep the link private, since anyone who has it can open the page.</p></>}</>);
      setA(''); setB(''); setWho(EMPTY);
    } catch (x) { setError(errorText(x)); setToken(''); setAttempt(n => n + 1); await refresh(); }
    setBusy(false);
  };
  const field = (k: keyof typeof EMPTY) => ({ value: who[k], onChange: (e: { target: { value: string } }) => setWho({ ...who, [k]: e.target.value }) });

  // What this month asks for: the shortest stay, and the price a night.
  const days = month ? Array.from({ length: nights(month, addMonths(month, 1)) }, (_, i) => add(month, i)).filter(d => d >= from0) : [], ends = (l: number[]) => [Math.min(...l), Math.max(...l)], mins = days.length ? ends(days.map(least)) : [1, 1], costs = days.length ? ends(days.map(d => season(S, d)?.rate ?? S.baseRate)) : null;
  const message = failed ? 'The calendar did not load. Please refresh the page.' : !ready ? 'Loading the calendar…'
    : hint.text ? hint.text : !a ? `Choose the day you arrive. ${S.notice && from0 === first && first.slice(0, 7) === month.slice(0, 7) ? `The first day you can arrive is ${fmt(first)}. ` : ''}${mins[1] > 1 ? mins[0] === mins[1] ? `Stays this month are ${mins[0]} nights or more.` : `Stays are ${mins[0]} nights or more, and ${mins[1]} on some dates.` : ''}${days.some(d => blocks.some(x => d >= x.start && d < x.end)) ? ' Crossed-out nights are taken.' : ''}` : q && !good && !trying ? `${q.error} ${from ? `Leave on ${fmt(from)} or later.` : 'Choose another day to arrive.'}` : !b || trying ? end ? `${fmt(a)} to ${fmt(end)}, ${count(nights(a, end))}` : stop && room < least(a) ? `Only ${count(room)} ${room === 1 ? 'is' : 'are'} free from ${fmt(a)}, and stays then are ${least(a)} nights or more. Please choose another day to arrive.` : `Arriving ${dated(a)}. Now choose the day you leave${least(a) > 1 ? `, at least ${least(a)} nights later` : ''}.`
    : `${dated(a, { weekday: 'short', month: 'short', day: 'numeric' })} to ${dated(b, { weekday: 'short', month: 'short', day: 'numeric' })}, ${count(nights(a, b))}${good && priced ? `, ${usd(good.total)}` : ''}`;

  const words = agreed(S), sign = words ? [SIGN] : [], terms = (termsOf(S) || words || !!S.deposit) && <>{termsOf(S) && <div className="terms">{priced ? <><b>If your plans change</b><p>{firm && final || S.noRefundOnly ? we(NO_REFUND) : S.cancellation}</p></> : <><b>Asking is free</b><p>You owe nothing until you have your price and choose to pay. It comes with the cancellation terms, so you can read them first.</p></>}</div>}{!!S.deposit && <div className="terms"><b>Damage deposit, up to {usd(S.deposit)}</b><p>Not part of the price. {own || !S.payOnline ? we('The owners arrange it with you.') : 'We keep your card for it. Nothing is charged unless something is damaged.'}</p></div>}{words && <details className="terms g-terms"><summary>Read the rental agreement</summary><p>{S.instantBook && !own ? 'You sign this after you pay, so please read it first.' : we('You sign this once the owners say yes, before you pay. You can read it now.')}</p><p className="g-words">{words}</p></details>}</>;
  // aria-disabled, so keyboard focus stays on a button that has just reached its limit.
  const step = (off: boolean, go: () => void) => ({ 'aria-disabled': off, onClick: () => { if (!off) go(); } });
  return <section className="band" id="book"><div className="in"><h2 className="g-vh">Book your stay</h2>{kept && kept.in >= today() && (kept.until || kept.rate) && <p className="g-kept">{gone ? `${dated(kept.in)} to ${dated(kept.out)} has now been taken. Ask ${kept.from} about other dates.` : kept.until ? `${dated(kept.in)} to ${dated(kept.out)} is held for you until ${fmt(kept.until)}${kept.rate ? `, at ${usd(kept.rate)} a night` : ''}.` : `From ${kept.from}: ${dated(kept.in)} to ${dated(kept.out)} at ${usd(kept.rate!)} a night.`} {!theirs && !gone && <button type="button" className="g-link" onClick={() => { setA(kept.in); setB(kept.out); setMonth(kept.in.slice(0, 7) + '-01'); }}>Use these dates</button>}</p>}<div className="bk">
    <div className="g-cal">
      <header><button className="ghost" aria-label="Previous month" {...step(!month || month <= now, () => setMonth(addMonths(month, -1)))}>‹</button><h3 aria-live="polite" ref={title} tabIndex={-1}>{month && fmt(month, { month: 'long', year: 'numeric' })}</h3><button className="ghost" aria-label="Next month" {...step(!month || addMonths(month, 1) > last, () => setMonth(addMonths(month, 1)))}>›</button></header>
      {costs && ready && priced && !theirs && <p className="small g-cost">{costs[0] === costs[1] ? usd(costs[0]) : `${usd(costs[0])} to ${usd(costs[1])}`} a night this month</p>}
      <p role="status" className={`g-say ${(q && !good && !trying) || hint.text || (picking && !!stop && room < least(a)) ? 'err' : ''}`}>{message}</p>
      <div className="grid" key={month} ref={grid} onPointerLeave={() => setOver('')}>
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => <small key={d}>{d}</small>)}
        {month && Array.from({ length: new Date(month).getUTCDay() }, (_, i) => <span key={'x' + i} />)}
        {month && Array.from({ length: nights(month, addMonths(month, 1)) }, (_, i) => {
          const d = add(month, i), taken = blocks.some(x => d >= x.start && d < x.end);
          const off = !ready || d < from0 || d > last || (taken && !canLeave(d) && d !== b);
          return <button key={d} disabled={off} onClick={() => pick(d)} onPointerEnter={e => { if (e.pointerType === 'mouse') setOver(d); }} onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setOver(d); }} aria-pressed={d === a || d === b} className={`${d === a || (d === b && !trying) ? 'g-end' : ''} ${a && end && end > a && d >= a && d <= end ? d === a ? 'from' : d === end ? trying ? 'to g-try' : 'to' : 'mid' : ''} ${taken && d !== b ? 'taken' : ''}`}
            aria-label={`${fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}${taken && d !== b ? ', taken' : ''}`}>{i + 1}</button>;
        })}
      </div>
      <div className="calfoot">{a && <button className="g-link" onClick={() => { setA(''); setB(''); setHint({ on: '', text: '' }); title.current?.focus(); }}>Clear dates</button>}</div>{good && !done && !soon && <button className="btn g-continue" onClick={() => { result.current?.focus({ preventScroll: true }); result.current?.scrollIntoView({ block: 'start' }); }}>Next: guests and details</button>}
    </div>
    <div className="sum" ref={result} tabIndex={-1}>
      {done ? <Done>{done}</Done> : <>
        <div className="g"><span>Guests, up to {S.maxGuests}</span><div><button className="ghost" aria-label="Fewer guests" {...step(guests < 2, () => setGuests(guests - 1))}>−</button><b key={guests}>{guests}</b><button className="ghost" aria-label="More guests" {...step(guests >= S.maxGuests, () => setGuests(guests + 1))}>+</button></div></div>
        <div aria-live="polite">
          {!ready ? null : !q ? !priced ? <p className="small">Choose your dates and ask. {we('The owners reply by email with your price.')}</p> : <p className="small">From {usd(fromRate(S))} a night{S.cleaningFee > 0 && ', plus cleaning'}.{sampleNote(S)} Choose your dates to see the total.</p>
            : !good ? <p className="err">{q.error}</p> : !priced ? <><Line l="Your dates" v={count(good.nights)} c="tot" /><p className="small">{theirs && kept!.rate ? `Your rate is ${usd(kept!.rate)} a night, set by ${kept!.from}.` : we('The owners send you the price by email. You only pay if you want the stay.')}</p></> : <>
              {flex && final && <fieldset className="g-two"><legend>Choose your rate</legend>{([[false, 'Refundable', flex.total, S.cancellation], [true, 'Non-refundable', final.total, 'Nothing is paid back if you cancel.']] as const).map(([on, name, total, say]) => <label key={name}><input type="radio" name="refund" checked={firm === on} onChange={() => setFirm(on)} /><span><b>{name}</b><b>{usd(total)}</b><span className="small">{say}</span></span></label>)}</fieldset>}
              {good.groups.map(g => <Line key={g.name + g.rate} l={`${g.nights} ${g.nights > 1 ? 'nights' : 'night'} at ${usd(g.rate)}`} v={usd(g.rate * g.nights)} />)}
              {good.off > 0 && <Line l={`Non-refundable, ${S.noRefund}% less`} v={`−${usd(good.off)}`} />}
              {good.cleaning > 0 && <Line l="Cleaning" v={usd(good.cleaning)} />}{S.taxRate > 0 && <Line l="Taxes" v={usd(good.tax)} />}<Line l="Total" v={usd(good.total)} c="tot" key={good.total} />
              {theirs && kept!.rate && <p className="small">Your rate, set by {kept!.from}. Other dates are at the usual rate.</p>}
              <p className="small">Prices are in US dollars.</p>{S.sample && <p className="small">{sampleNote(S).trim()}</p>}
            </>}
        </div>
        {good && !soon ? <button className="btn g-tell" onClick={() => named.current?.focus()}>Next: your details</button> : <>{!soon && ready && <button className="btn g-choose" onClick={choose}>{a ? 'Choose the day you leave' : 'Choose your dates'}</button>}{terms}</>}
        {soon && <div className="g-check"><p>You cannot book here yet. {OPEN ? 'The owners are still setting their prices.' : 'We are still setting our prices.'}</p>{S.contactEmail && <a className="btn" href={`mailto:${S.contactEmail}?subject=${encodeURIComponent(`${name}${good ? `, ${fmt(a)} to ${fmt(b)}` : ''}`)}`}>{we('Write to the owners')}</a>}</div>}{good && !soon && <form onSubmit={submit}>
          {advisor && <p className="small">Booking for a client, as {advisor.name}, {advisor.agency}{share ? `. Your ${share}% on the nights${priced ? ` is about ${usd(good.room * share / 100)},` : ' is'} paid by the owners after the stay` : ''}. <button type="button" className="g-link" onClick={() => { advising.set(); setAdvisor(undefined); if (advisor.pct !== undefined) { partnered.set(); setPartner(undefined); } }}>I am booking for myself</button></p>}
          {partner && !advisor && !asked && <p className="small">{we(`${partner.name} sent you here. If you stay, the owners pay them a commission.`)}</p>}
          <label>{advisor ? 'Your client’s name' : 'Name'}<input autoComplete={advisor ? 'off' : 'name'} maxLength={120} ref={named} required {...field('name')} /></label>
          <label>{advisor ? 'Your email' : 'Email'}<input type="email" autoComplete="email" maxLength={200} required {...field('email')} /></label>
          <label>{advisor ? 'Your phone' : 'Phone'}<input type="tel" autoComplete="tel" minLength={7} maxLength={40} required {...field('phone')} /></label>
          <label>{advisor ? 'What brings them to Cabo? (optional)' : 'What brings you to Cabo? (optional)'}<textarea rows={2} maxLength={2000} placeholder="A birthday, a quiet week, arriving with a toddler" {...field('message')} /></label>
          {!store.demo && <Turnstile key={attempt} onToken={passed} onFail={checkFailed} onSlow={slowly} />}
          {terms}
          <p className="g-check">{dated(a)} to {dated(b)}, {people(guests)}{priced && <>, <b>{usd(good.total)}</b></>}{priced && (firm && final || S.noRefundOnly) && ', non-refundable'}</p>
          <button disabled={!ready || busy || (!store.demo && !token)}>{busy ? 'Sending…' : S.instantBook && !own ? 'Go to payment' : 'Request these dates'}</button>
          {!store.demo && !token && !busy && !error && <p className="small" role="status">{slow || 'Checking that you are a person…'}</p>}
          <p className="small">By sending this you accept our <Link href="/terms">terms</Link>. Our <Link href="/privacy">privacy page</Link> says how we use your details.</p>
        </form>}
        <p className="err" role="alert">{error}</p>
        <div className="next"><h3>What happens next</h3><ol>{(own ? [...(priced ? ASK : QUOTED), ...sign, DIRECT] : asked && S.payOnline && !S.instantBook ? [...(priced ? ASK : QUOTED), ...sign, EITHER] : S.instantBook ? [...PAY, ...(words ? [SIGN_LAST] : [])] : [...(priced ? ASK : QUOTED), ...sign, S.payOnline ? CARD : DIRECT]).map(x => <li key={x}>{x}{x === DIRECT && !!S.payDays && ` You have ${S.payDays === 1 ? '1 day' : `${S.payDays} days`} after our yes, or until the day before you arrive if that is sooner.`}</li>)}</ol></div>
      </>}
    </div>
    {!soon && !done && <Trust S={S} card={S.instantBook && !own} slug={slug} cabo={cabo} subject={good ? `${name}, ${fmt(a)} to ${fmt(b)}` : `A question about ${name}`} />}
  </div>{!soon && priced && !!S.seasons.length && <Year S={S} go={d => { setMonth(d.slice(0, 7) + '-01'); title.current?.focus({ preventScroll: true }); title.current?.scrollIntoView({ block: 'center' }); }} />}</div></section>;
}
