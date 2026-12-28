'use client';
import Link from 'next/link';
import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { agreed } from '@/lib/agreement';
import { usd } from '@/lib/format';
import { amenitiesOf, homesAt, isShared } from '@/lib/properties';
import { PLANS } from '@/lib/plans';
import { asksPrice, factsOf, homeOf, sampleNote } from '@/lib/site';
import type { Settings, Shot, SiteData } from '@/lib/types';
import { Booking } from './Booking';
import { keepStay } from './Browse';
import { FloorPlan } from './FloorPlan';
import { Page, Photo, Title } from './Frame';
import { bookFor, caboOf, linksFor, pageOf, placeOf, type PageId } from './pages';
import { Reviews } from './Reviews';
import { Rooms } from './Rooms';
import { SiteDataProvider, fromRate } from './SiteData';
import { we } from '@/lib/voice';

const Rows = ({ rows }: { rows: [string, string][] }) => rows.filter(r => r[1]).map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>);
const Door = ({ to, name, text, shot }: { to: string; name: string; text: string; shot?: Shot }) => <Link className={`door ${shot?.src ? '' : 'bare'}`} href={to}><Photo shot={shot} alt="" /><span><b>{name}</b><small>{text}</small></span></Link>;
/** The way on from each page, so nobody has to go back to the menu. */
export const Next = ({ to, name }: { to: string; name: string }) => <Link className="onward" href={to}><span>Next</span><b>{name}</b><i aria-hidden="true">→</i></Link>;

/** What happens from asking to arriving, and the last way to book on the front page. */
function How({ S, name, to }: { S: Settings; name: string; to: string }) {
  const now = !!(S.instantBook && S.payOnline), sign = (say: string): [string, string][] => agreed(S) ? [['You sign the rental agreement', `${say} You can read it first, where you choose your dates.`]] : [];
  const pay: [string, string] = ['You pay', S.payOnline ? 'By card, on your private page.' : we('Straight to the owners, such as by Zelle or Venmo. Your private page says how.')], steps: [string, string][] = [
    ...(now ? [['You choose your dates', 'You see the price before you decide.'], pay, ...sign('On your private page, by typing your name.')] : [['You ask for your dates', asksPrice(S) ? 'Nothing is charged when you ask.' : 'You see the price first. Nothing is charged when you ask.'], asksPrice(S) ? [we('The owners send your price'), we('The owners reply by email. If your dates are free, they are held for you.')] : [we('The owners say yes'), we('The owners reply by email, and your dates are held for you.')], ...sign('On your private page, by typing your name, before you pay.'), pay]) as [string, string][],
    ['You arrive', 'The address and how to get in are on your private page before you travel.']];
  return <section className="band know asking"><div className="in"><h2>How booking works</h2><ol>{steps.map(([t, d]) => <li key={t}><b>{t}</b><span>{d}</span></li>)}</ol>
    <p className="then"><Link className="btn" href={to}>{asksPrice(S) ? 'See dates' : 'See dates and prices'}</Link>{S.contactEmail && <a href={`mailto:${S.contactEmail}?subject=${encodeURIComponent(`A question about ${name}`)}`}>{we('Ask the owners a question')}</a>}</p></div></section>;
}

/** One home, a page at a time. Without `page`, its front. */
export function HomePage({ site, sites, page }: { site: SiteData; sites: SiteData[]; page?: PageId }) {
  const { settings: S } = site, h = homeOf(S), place = placeOf(site), own = h.photos.filter(p => !isShared(p)), [cover, ...rest] = own.length ? own : h.photos, facts = factsOf(S), many = homesAt(sites, place).length > 1;
  const find = (r: RegExp) => rest.find(p => r.test(p.name)) ?? rest[0], shared: Shot[] = [...(place?.shared ?? []), ...h.photos.filter(isShared)], view = shared[0], may = amenitiesOf(h), cabo = caboOf(place, sites), plan = PLANS[h.plan ?? ''], to = (p: PageId) => pageOf(site, p);

  const loved = (h.loved ?? '').split('\n').map(l => l.trim()).filter(Boolean).map((l): [string, string] => { const i = l.indexOf(':'); return i < 1 ? [l, 'One of our favorites.'] : [l.slice(0, i).trim(), l.slice(i + 1).trim() || 'One of our favorites.']; });
  useEffect(() => { if (page !== 'book') keepStay(site.id); }, [page, site.id]);

  // Once the front has loaded, fetch the first rooms' photos quietly, so they are there when the visitor walks in. Not on a data-saving connection.
  const ahead = page ? '' : own.slice(0, 5).map(p => p.src).join('\n');
  useEffect(() => {
    if (!ahead || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const go = () => { timer = setTimeout(() => ahead.split('\n').forEach(src => { const i = new Image(); i.fetchPriority = 'low'; i.src = src; }), 600); };
    if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
    return () => { clearTimeout(timer); removeEventListener('load', go); };
  }, [ahead]);

  const pages: Record<PageId, () => ReactNode> = {
    rooms: () => <><Title over={h.name}>The rooms</Title>
      {plan && <FloorPlan plan={plan} shots={own} />}
      {rest.length ? <Rooms shots={own} title={plan && 'Every photo'} /> : <section className="band slim"><div className="in"><p>Photos are on their way.</p></div></section>}
      {(h.inside || h.beds) && <section className="band with"><div className="in"><div><h2>Private to you</h2><dl><Rows rows={[['Beds', h.beds], ['In the home', h.inside]]} /></dl></div></div></section>}
      <Next to={to('building')} name="Pools and building" /></>,
    building: () => <><Title over={h.name}>Pools and building</Title>
      {view && <section className="g-shared" aria-label="What you can use">{shared.map((s, i) => <figure key={s.id}><div className="frame"><Photo shot={s} eager={!i} /></div><figcaption><b>{s.name}</b>{s.text && <span>{s.text}</span>}</figcaption></figure>)}</section>}
      <section className="place alone">
        <div className="g-words"><h2>{h.placeTitle || h.area}</h2>{h.placeText && <p>{h.placeText}</p>}<dl><Rows rows={[['What you can use', may], ['The building', [place && `The home is at ${place.name}.`, h.building].filter(Boolean).join(' ')], ['Nearby', h.nearby], ['Getting here', h.gettingHere]]} /></dl>{may && <p>You share these with others who live or stay there. Your own terrace and plunge pool are under Rooms.</p>}</div></section>
      {place && 'said' in place && <section className="band g-said"><div className="in">
        <div className="g-said-top"><h2>About the building</h2><p>From {place.said.site} reviews of {place.name}, read in {place.said.seen}. These guests stayed in the building, and may have had a different home.</p></div>
        <ul>{place.said.list.map(q => <li key={q.by}><blockquote>“{q.words}”</blockquote><p className="by"><a href={q.url} target="_blank" rel="noopener nofollow">{q.by}, {q.when}</a></p></li>)}</ul>
        <p className="more"><a href={place.said.url} target="_blank" rel="noopener nofollow">Read the reviews on {place.said.site}</a></p></div></section>}
      <Next to={cabo} name="Cabo" /></>,
    book: () => <><Title over={h.name}>Dates and booking</Title><Booking cabo={cabo} />
      <section className="band know"><div className="in"><h2>Before you book</h2><dl><Rows rows={[['Check-in and check-out', h.arrival], ['House rules', h.rules]]} />{S.sample && S.contactEmail && <div><dt>Questions</dt><dd><a href={`mailto:${S.contactEmail}?subject=${encodeURIComponent(`A question about ${h.name}`)}`}>{we('Write to the owners')}</a></dd></div>}</dl></div></section></>,
  };
  return <SiteDataProvider site={site}>
    <Page place={place} sites={sites} mark={many ? undefined : h.name} clear={!page && !!cover?.src} links={linksFor(place, sites, site)} book={page === 'book' ? undefined : bookFor(place, sites, site)} foot={{ place: h.area, email: S.contactEmail }}>
      {page ? pages[page]() : <>
        <section className={`hero ${cover?.src ? '' : 'plain'}`}>
          <div className="art"><Photo shot={cover} alt={`${h.name}: ${cover?.name}`} eager /></div>
          <div className="t"><div><p className="where">{h.area}</p><h1>{h.name}</h1></div><div>{h.tagline && <p>{h.tagline}</p>}<Link className="btn" href={to('book')}>Book your stay</Link><p className="direct">{!asksPrice(S) && <>From {usd(fromRate(S))} a night{S.cleaningFee > 0 && ', plus cleaning'}.{sampleNote(S)} </>}Book direct with the owners.</p></div></div>
        </section>
        <section className="band intro"><div className="in">
          {h.headline && <h2>{h.headline}</h2>}{h.intro && <p>{h.intro}</p>}
          {!!facts.length && <dl className="facts" style={{ '--n': facts.length } as CSSProperties}>{facts.map(([n, w]) => <div key={w}><dt>{w}</dt><dd>{n}</dd></div>)}</dl>}
        </div></section>
        <section className="doors" aria-label="Look around">
          <Door to={to('rooms')} name="The rooms" text={own.length ? `${own.length} photos` : h.beds} shot={find(/king|bed/i)} />
          <Door to={to('building')} name="Pools and building" text="What you can use" shot={view} />
          <Door to={cabo} name="Cabo" text="What to do, and when to come" shot={{ id: 'arch', name: 'The arch', text: '', src: '/cabo/arch.webp' }} />
        </section>
        {h.hosts && <section id="hosts" className={`band hosts ${h.hostPhoto ? '' : 'alone'}`}><div className="in">{h.hostPhoto && <Photo shot={{ id: 'hosts', name: h.hostsTitle || 'The owners', text: '', src: h.hostPhoto }} />}<div><h2>{h.hostsTitle || 'Meet your hosts'}</h2>{h.hosts.split(/\n+/).map(t => <p key={t}>{t}</p>)}</div></div></section>}
        {!!loved.length && <section className="band know loved"><div className="in"><h2>Places we love</h2><p>Our own favorites in Cabo.</p><dl><Rows rows={loved} /></dl></div></section>}
        <Reviews list={site.reviews} />
        {!S.sample && <How S={S} name={h.name} to={to('book')} />}</>}
    </Page>
  </SiteDataProvider>;
}
