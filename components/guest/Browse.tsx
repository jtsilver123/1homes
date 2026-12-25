'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usd } from '@/lib/format';
import { add, ok, overlaps, quote, today } from '@/lib/pricing';
import type { Property } from '@/lib/properties';
import { BRAND, asksPrice, factsOf, homeOf, sampleNote } from '@/lib/site';
import type { SiteData } from '@/lib/types';
import { Page, Photo } from './Frame';
import { linksFor } from './pages';
import { fromRate } from './SiteData';

/** Dates and guests travel in the address, so Back and shared links keep them. */
/** Holds dates chosen elsewhere until the booking page opens. */
export const keepStay = (home: string) => {
  const s = readStay();
  if (s.a) try { const k = 'draft-' + home, d = JSON.parse(sessionStorage.getItem(k) ?? '{}'); sessionStorage.setItem(k, JSON.stringify({ ...d, a: s.a, b: s.b, guests: s.guests || d?.guests || 2 })); } catch {}
};
export const readStay = () => {
  const q = new URLSearchParams(location.search), a = q.get('in') ?? '', b = q.get('out') ?? '', n = Math.floor(Number(q.get('guests')));
  const good = ok(a) && a >= today();
  return { a: good ? a : '', b: good && ok(b) && b > a ? b : '', guests: n > 0 && n < 100 ? n : 0 };
};

export function Browse({ sites, all, place }: { sites: SiteData[]; all: SiteData[]; place: Property }) {
  const [a, setA] = useState(''), [b, setB] = useState(''), [guests, setGuests] = useState(2), [now, setNow] = useState('');
  useEffect(() => { const s = readStay(); setNow(today()); setA(s.a); setB(s.b); if (s.guests) setGuests(s.guests); }, []);
  const both = !!a && !!b && b > a;
  const query = new URLSearchParams({ ...(a && { in: a }), ...(both && { out: b }), ...(guests !== 2 && { guests: String(guests) }) }).toString();
  useEffect(() => { if (now) history.replaceState(history.state, '', location.pathname + (query && '?' + query) + location.hash); }, [now, query]);

  const most = Math.max(guests, ...sites.map(s => s.settings.maxGuests));
  const shown = sites.filter(s => s.settings.maxGuests >= guests && !(both && overlaps(a, b, s.blocks)));
  const clear = () => { setA(''); setB(''); setGuests(2); };
  const cover = sites.map(s => homeOf(s.settings).photos[0]).find(p => p?.src);

  return <Page place={place} sites={all} clear={!!cover} links={linksFor(place, all)} book="#dates">
      <section className={`hero ${cover ? '' : 'plain'}`}>
        <div className="art"><Photo shot={cover} alt="" eager /></div>
        <div className="t"><h1>{BRAND}</h1><div><p>Private homes at {place.name}, each chosen by us.</p><a className="btn" href="#dates">Book your stay</a><p className="direct">Book direct with the owners.</p></div></div>
      </section>

      <section className="band g-homes" id="homes"><div className="in">
        <h2>The homes</h2>
        <form className="find" id="dates" onSubmit={e => e.preventDefault()}>
          <label>Arrive<input type="date" min={now} value={a} onChange={e => { setA(e.target.value); if (b && e.target.value >= b) setB(''); }} /></label>
          <label>Leave<input type="date" min={a ? add(a, 1) : now} value={b} onChange={e => setB(e.target.value)} /></label>
          <label>Guests<select value={guests} onChange={e => setGuests(+e.target.value)}>{Array.from({ length: most }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label>
          <button type="button" className="g-link" disabled={!a && !b && guests === 2} onClick={clear}>Clear</button>
        </form>
        <p className="g-vh" role="status">{now && `${shown.length} ${shown.length === 1 ? 'home' : 'homes'} shown`}</p>

        {shown.map(s => {
          const h = homeOf(s.settings), q = both ? quote(s.settings, a, b, guests) : null;
          return <article className="entry" key={s.id}><Link href={`/homes/${s.slug}${query && '?' + query}`}>
            <div className="frame"><Photo shot={h.photos[0]} alt="" /></div>
            <div className="g-words"><p className="where">{h.area}</p><h3>{h.name}</h3>{h.tagline && <p>{h.tagline}</p>}
              <p className="g-line">{factsOf(s.settings).map(f => f.join(' ')).join(', ')}</p>
              <p className="g-line" key={query}>{asksPrice(s.settings) ? q?.error ?? 'Price on request' : !q ? `From ${usd(fromRate(s.settings))} a night${s.settings.cleaningFee > 0 ? ', plus cleaning' : ''}${s.settings.sample ? `.${sampleNote(s.settings)}` : ''}` : q.error !== undefined ? q.error : `${usd(q.total)} for ${q.nights} ${q.nights > 1 ? 'nights' : 'night'}${s.settings.sample ? `.${sampleNote(s.settings)}` : ''}`}</p>
              <span className="go">See the home</span></div>
          </Link></article>;
        })}
        {!shown.length && <div className="none"><h3>No homes are free for those dates</h3><p>Try other dates or fewer guests.</p><button className="ghost" onClick={clear}>Show all homes</button></div>}
      </div></section>
  </Page>;
}
