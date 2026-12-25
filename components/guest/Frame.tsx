'use client';
import { OPEN } from '@/lib/phase';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { owner } from '@/lib/back';
import { colours, placesOf, propertyOf, type Property, type PropertyId } from '@/lib/properties';
import { BRAND } from '@/lib/site';
import { SOFT } from '@/lib/soft';
import { store } from '@/lib/store';
import type { Shot, SiteData } from '@/lib/types';
import { Logo } from './Logo';
import { caboOf } from './pages';

/** A soft preview behind a photo until it arrives. */
export const softly = (src: string) => SOFT[src] ? { backgroundImage: `url(${SOFT[src]})` } : undefined;
/** A home's photo, or a plain linen block until there is one. */
export const Photo = ({ shot, eager, alt }: { shot?: Shot; eager?: boolean; alt?: string }) => shot?.src
  ? <img className="ph" src={shot.src} alt={alt ?? shot.name} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" style={softly(shot.src)} />
  : <div className="ph blank" />;

/** The colours and mood of one property. They reach everything inside. */
export const Look = ({ at, children }: { at?: PropertyId; children: ReactNode }) => {
  const p = propertyOf(at);
  return <div className="g-look" data-shape={p?.shape} style={colours(p?.guest)}>{children}</div>;
};

let was: PropertyId | undefined;
/** Moves between properties. Each side has its own address, so it can be shared and found in search. The marker slides over from the side just left. */
function Switch({ places, at }: { places: Property[]; at: PropertyId }) {
  const [from, setFrom] = useState('');
  useEffect(() => { if (was && was !== at) setFrom(places.findIndex(p => p.id === was) < places.findIndex(p => p.id === at) ? 'left' : 'right'); was = at; }, [at, places]);
  return <nav className="g-switch" aria-label="Choose a property"><div>{places.map((p, i) => <Link key={p.id} href={i ? p.path : '/'} aria-current={p.id === at ? 'true' : undefined} className={p.id === at ? from : ''}>{p.name}</Link>)}</div></nav>;
}

/** Everything around a guest page: the look, the switch, the header and the footer. */
export function Page({ place, sites, mark, clear, links, book, foot, children }: { place: Property; sites: SiteData[]; mark?: string; clear?: boolean; links: [string, string][]; book?: string; foot?: { place?: string; email?: string }; children: ReactNode }) {
  const places = placesOf(sites);
  return <Look at={place.id}>{places.length > 1 && <Switch places={places} at={place.id} />}<Demo /><Header mark={mark} home={places.length > 1 ? place.path : '/'} clear={clear} links={links} book={book} /><main>{children}</main><Footer mark={mark} note={place.note} cabo={caboOf(place, sites)} {...foot} email={foot?.email || (sites.length === 1 ? sites[0].settings.contactEmail : undefined)} /></Look>;
}
/** The top of an inner page. */
export const Title = ({ over, children }: { over: string; children: ReactNode }) => <div className="g-title"><p className="where">{over}</p><h1>{children}</h1></div>;

/** `clear` lets the header sit over a dark photo until the visitor scrolls. */
export function Header({ mark = BRAND, home = '/', clear, links = [], book, signin }: { /** The owners' page offers this instead of a link to itself. */ signin?: boolean; mark?: string; home?: string; clear?: boolean; links?: [string, string][]; book?: string }) {
  const [down, setDown] = useState(false), here = usePathname(), menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const f = () => setDown(scrollY > 80);
    f(); addEventListener('scroll', f, { passive: true });
    const away = (e: PointerEvent) => { if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false; };
    addEventListener('pointerdown', away);
    return () => { removeEventListener('scroll', f); removeEventListener('pointerdown', away); };
  }, []);
  return <header className={`top ${clear && !down ? '' : 'solid'}`}>
    <nav aria-label="Main">{links.map(([href, name]) => <Link key={href} href={href} aria-current={here === href ? 'page' : undefined}>{name}</Link>)}</nav>
    {!!links.length && <details className="g-menu" ref={menu} onKeyDown={e => { if (e.key === 'Escape' && menu.current?.open) { menu.current.open = false; menu.current.querySelector('summary')?.focus(); } }}><summary aria-label="Menu"><i /><i /></summary><nav aria-label="Menu" onClick={() => { menu.current!.open = false; }}>{links.map(([href, name]) => <Link key={href} href={href} aria-current={here === href ? 'page' : undefined}>{name}</Link>)}{OPEN && <Link href={signin ? '/admin' : '/owners'}>{signin ? 'Sign in' : 'For owners'}</Link>}</nav></details>}
    <Link className="mark" href={home}>{mark === BRAND && <Logo />}<span>{mark}</span></Link>
    <div className="g-end">{OPEN && links.length > 0 && <Link className="own" href={signin ? '/admin' : '/owners'}>{signin ? 'Sign in' : 'For owners'}</Link>}{book && <Link className="btn" href={book}>Book your stay</Link>}</div>
  </header>;
}

export const Demo = () => store.demo ? <div className="g-demo">Preview: rates and terms are samples, and requests are saved only in this browser. <Link href="/admin">Open the owner side</Link></div> : <Back />;

/** Only in a browser where an owner is signed in. Guests never see it. */
function Back() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(!store.demo && owner.here()), []);
  return on ? <div className="g-demo g-back"><Link href="/admin">‹ Back to admin</Link> <span>This is what guests see.</span></div> : null;
}

export function Footer({ mark = BRAND, place, note, email, cabo = '/cabo' }: { cabo?: string; mark?: string; place?: string; note?: string; email?: string }) {
  return <footer className="g-foot"><div className="in"><div className="mark">{mark === BRAND && <Logo />}<span>{mark}</span></div><div className="row2">
    <p>{place ? `${place}. Rented to you by the people who own it.` : OPEN ? 'Each home is rented to you by the people who own it.' : 'Rented to you by the people who own it.'}{note && ` ${note}`}</p>
    <nav aria-label="Footer">{email && <a href={`mailto:${email}`}>{email}</a>}<Link href={cabo}>Cabo guides</Link>{OPEN && <Link href="/owners">For owners</Link>}<Link href="/advisors">For travel advisors</Link><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/admin">Owner sign-in</Link></nav>
  </div></div></footer>;
}

/** A calm page for when there is nothing else to show. */
export const Note = ({ title, children }: { title: string; children?: ReactNode }) => <>
  <Demo /><Header />
  <main className="note"><h1>{title}</h1>{children}</main>
</>;
