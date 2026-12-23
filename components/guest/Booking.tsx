'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { errorText, fmt, usd } from '@/lib/format';
import { add, addMonths, nights, overlaps, quote, today } from '@/lib/pricing';
import { store } from '@/lib/store';
import { useSiteData } from './SiteData';
import { Turnstile } from './Turnstile';

const DRAFT = 'casa-draft', EMPTY = { name: '', email: '', phone: '', message: '' };
const Line = ({ l, v, c = '' }: { l: string; v: string; c?: string }) => <div className={`ln ${c}`}><span>{l}</span><span>{v}</span></div>;

export function Booking() {
  const { settings: S, blocks, status, refresh } = useSiteData();
  const [month, setMonth] = useState(''); // set in the browser, so a page built last week still opens on this month
  const [a, setA] = useState(''), [b, setB] = useState(''), [guests, setGuests] = useState(2), [who, setWho] = useState(EMPTY);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState<ReactNode>(null);
  const [over, setOver] = useState(''), result = useRef<HTMLDivElement>(null);
  const [token, setToken] = useState(''), [attempt, setAttempt] = useState(0);
  const checkFailed = useCallback(() => setError('The check that you are a person did not load. Please refresh the page.'), []);

  // Restore a half-finished request, for example after coming back from the payment page.
  useEffect(() => {
    let start = today();
    try {
      const d = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null');
      if (d && (!d.a || d.a >= start)) { setA(d.a); setB(d.b); setGuests(d.guests); setWho({ ...EMPTY, ...d.who }); start = d.a || start; }
    } catch {}
    setMonth(start.slice(0, 7) + '-01');
    if (location.hash === '#booked') {
      setDone(<><h3>Thank you</h3><p>Stripe is emailing your receipt. Your dates are confirmed once the payment clears.</p></>);
      document.getElementById('book')?.scrollIntoView();
    }
  }, []);
  useEffect(() => { if (month) try { sessionStorage.setItem(DRAFT, JSON.stringify({ a, b, guests, who })); } catch {} }, [month, a, b, guests, who]);
  // Someone else took the dates while this visitor was choosing.
  useEffect(() => { if (a && b && overlaps(a, b, blocks)) { setA(''); setB(''); } }, [a, b, blocks]);

  const ready = status === 'ready' && !!month, now = today(), last = add(now, S.maxAdvanceDays);
  const picking = !!a && !b, stop = picking ? blocks.map(x => x.start).filter(s => s > a).sort()[0] : undefined;
  const q = a && b ? quote(S, a, b, guests) : null, good = q && q.error === undefined ? q : null;
  // While choosing a departure, show the stay it would make.
  const canLeave = (d: string) => picking && d > a && (!stop || d <= stop) && d <= last; // a taken night is still a fine morning to leave
  const end = b || (canLeave(over) ? over : '');
  const count = (n: number) => `${n} ${n === 1 ? 'night' : 'nights'}`;
  const pick = (d: string) => { if (!a || b || d <= a) { setA(d); setB(''); } else setB(d); };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const r = await store.request({ checkin: a, checkout: b, guests, ...who }, token);
      if (r.url) { location.href = r.url; return; }
      setDone(<><h3>Your request is in</h3><p>{fmt(a)} to {fmt(b)}, {guests} {guests > 1 ? 'guests' : 'guest'}, {usd(r.total ?? 0)}. {store.demo ? <>In this preview it goes to the <Link href="/admin">owner side</Link> in this browser.</> : `We’ll reply to ${who.email}.`}</p><p className="small">Nothing has been charged, and the dates are held once the owners approve.</p></>);
      result.current?.focus({ preventScroll: true });
      result.current?.scrollIntoView({ block: 'nearest' });
      setA(''); setB(''); setWho(EMPTY);
    } catch (x) { setError(errorText(x)); setToken(''); setAttempt(n => n + 1); await refresh(); }
    setBusy(false);
  };
  const field = (k: keyof typeof EMPTY) => ({ value: who[k], onChange: (e: { target: { value: string } }) => setWho({ ...who, [k]: e.target.value }) });

  const message = status === 'failed' ? 'Availability did not load. Please refresh the page.' : !ready ? 'Loading availability…'
    : !a ? 'Choose your arrival date. Crossed-out nights are taken.' : !b ? end ? `${fmt(a)} to ${fmt(end)}, ${count(nights(a, end))}` : `Arriving ${fmt(a)}. Now choose your departure.`
    : `${fmt(a, { weekday: 'short', month: 'short', day: 'numeric' })} to ${fmt(b, { weekday: 'short', month: 'short', day: 'numeric' })}, ${count(nights(a, b))}`;

  return <section className="band" id="book"><div className="in"><h2>Check dates</h2><div className="bk">
    <div className="cal">
      <header><button className="ghost" aria-label="Previous month" disabled={!month || month <= now} onClick={() => setMonth(addMonths(month, -1))}>‹</button><h3 aria-live="polite">{month && fmt(month, { month: 'long', year: 'numeric' })}</h3><button className="ghost" aria-label="Next month" disabled={!month || addMonths(month, 1) > last} onClick={() => setMonth(addMonths(month, 1))}>›</button></header>
      <div className="grid" onPointerLeave={() => setOver('')}>
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => <small key={d}>{d}</small>)}
        {month && Array.from({ length: new Date(month).getUTCDay() }, (_, i) => <span key={'x' + i} />)}
        {month && Array.from({ length: nights(month, addMonths(month, 1)) }, (_, i) => {
          const d = add(month, i), taken = blocks.some(x => d >= x.start && d < x.end);
          const off = !ready || d < now || d > last || (taken && !canLeave(d));
          return <button key={d} disabled={off} onClick={() => pick(d)} onPointerEnter={() => setOver(d)} onFocus={() => setOver(d)} aria-pressed={d === a || d === b} className={`${d === a || d === b ? 'end' : a && end && d > a && d <= end ? (d === end ? 'mid tip' : 'mid') : ''} ${taken ? 'taken' : ''}`}
            aria-label={`${fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}${taken ? ', taken' : ''}`}>{i + 1}</button>;
        })}
      </div>
      <div className="calfoot"><p role="status">{message}</p>{a && <button className="link" onClick={() => { setA(''); setB(''); }}>Clear dates</button>}</div>
    </div>
    <div className="sum" ref={result} tabIndex={-1}>
      {done ? <div className="done"><svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><circle cx="24" cy="24" r="22" /><path d="M15 25l6.5 6.5L34 18" /></svg>{done}</div> : <>
        <div className="g"><span>Guests</span><div><button className="ghost" aria-label="Fewer guests" disabled={guests < 2} onClick={() => setGuests(guests - 1)}>−</button><b>{guests}</b><button className="ghost" aria-label="More guests" disabled={guests >= S.maxGuests} onClick={() => setGuests(guests + 1)}>+</button></div></div>
        <div aria-live="polite">
          {!ready ? null : !q ? <p className="small">From {usd(Math.min(S.baseRate, ...S.seasons.map(s => s.rate)))} a night. Pick dates to see the full price.</p>
            : !good ? <p className="err">{q.error}</p> : <>
              {good.groups.map(g => <Line key={g.name} l={`${g.nights} ${g.nights > 1 ? 'nights' : 'night'} at ${usd(g.rate)}`} v={usd(g.rate * g.nights)} />)}
              <Line l="Cleaning" v={usd(good.cleaning)} />{S.taxRate > 0 && <Line l="Taxes" v={usd(good.tax)} />}<Line l="Total" v={usd(good.total)} c="tot" />
              {!S.taxRate && <p className="small">Taxes not included.</p>}{S.sample && <p className="small">Sample rates.</p>}
            </>}
        </div>
        <form onSubmit={submit}>
          <label>Name<input autoComplete="name" maxLength={120} required {...field('name')} /></label>
          <label>Email<input type="email" autoComplete="email" maxLength={200} required {...field('email')} /></label>
          <label>Phone (optional)<input type="tel" autoComplete="tel" maxLength={40} {...field('phone')} /></label>
          <label>Anything we should know? (optional)<textarea rows={2} maxLength={2000} {...field('message')} /></label>
          {!store.demo && <Turnstile key={attempt} onToken={setToken} onFail={checkFailed} />}
          <button disabled={!ready || !good || busy || (!store.demo && !token)}>{busy ? 'Sending…' : S.instantBook ? 'Book and pay' : 'Request these dates'}</button>
          <p className="small">{S.instantBook ? 'You pay by card on the next page.' : 'You won’t be charged. The owners reply by email to confirm and arrange payment.'}</p>
          <p className="err" role="alert">{error}</p>
        </form>
      </>}
    </div>
  </div></div></section>;
}
