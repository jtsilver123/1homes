'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { dated, errorText, fmt, usd } from '@/lib/format';
import { advising, partnered } from '@/lib/invite';
import { store } from '@/lib/store';
import type { PartnerPage as Theirs } from '@/lib/types';
import { we } from '@/lib/voice';
import { Demo, Header, Note, Photo } from './Frame';

/** A partner's link, opened by someone they sent. It notes who sent them, then shows the home. */
export function Sent({ id }: { id: string }) {
  const go = useRouter(), [off, setOff] = useState(false);
  // If it is off or does not load, they are still welcome: nobody should be stopped by a commission.
  useEffect(() => { let on = true; store.openPartner(id).then(p => { if (!on) return; if (p) { partnered.set({ key: id, slug: p.slug, name: p.agency || p.name }); go.replace(`/homes/${p.slug}`); } else setOff(true); }, () => on && setOff(true)); return () => { on = false; }; }, [id, go]);
  return off ? <Note title="Welcome"><p>The link you followed has ended, but you can still see the home and ask for dates.</p><Link className="btn" href="/">See the site</Link></Note>
    : <><Demo /><Header /><main className="wait" aria-busy="true"><p className="vh" role="status">Opening the home</p></main></>;
}

const STATE = { request: 'Waiting for an answer', confirmed: 'Booked', declined: 'Not available', cancelled: 'Cancelled' } as Record<string, string>;

/** The partner's own page: their share, their link, and each stay they sent, without who the guest is. */
export function PartnerPage({ id }: { id: string }) {
  const [p, setP] = useState<Theirs | null>(), [error, setError] = useState(''), [told, setTold] = useState(''), [at, setAt] = useState('');
  useEffect(() => { setAt(location.origin); store.partnerPage(id).then(setP, e => setError(errorText(e))); }, [id]);
  if (error) return <Note title="Your page did not load"><p>{error} Refreshing the page may help.</p></Note>;
  if (p === undefined) return <><Demo /><Header /><main className="wait" aria-busy="true"><p className="vh" role="status">Opening your page</p></main></>;
  if (!p) return <Note title="We could not find that page"><p>{we('Check the link, or ask the owners for a new one.')}</p></Note>;
  const link = `${at}/with/${p.key}`, copy = async () => { try { await navigator.clipboard.writeText(link); setTold('Copied'); } catch { setTold('Copy was blocked. Press and hold the link to copy it.'); } };
  const share = async () => { try { await navigator.share({ title: p.home.name, url: link }); } catch (e) { if ((e as Error).name !== 'AbortError') copy(); } };
  const client = () => { partnered.set({ key: p.key, slug: p.slug!, name: p.agency || p.name }); advising.set({ name: p.name, agency: p.agency || p.name, pct: Number(p.pct) }); };
  const sum = (f: (s: Theirs['stays'][number]) => unknown) => p.stays.filter(f).reduce((n, s) => n + Number(s.fee ?? 0), 0), paid = sum(s => s.paid), due = sum(s => s.fee && !s.paid && s.checkout <= p.today), next = sum(s => s.fee && !s.paid && s.checkout > p.today);
  return <><Demo />
    <main className="invite"><div className="art"><Photo shot={p.home.photo ? { id: 'cover', name: p.home.name, text: '', src: p.home.photo } : undefined} alt="" eager /></div>
      <div className="letter partner"><p className="where">{p.home.name}</p><h1>Welcome, {p.name.split(' ')[0]}</h1>
        <p>You earn {Number(p.pct)}% of the price of the nights. {we('The owners')} pay you after your client has stayed.</p>
        {p.on ? <><div><h2>Your client books it</h2><p>Send them this link. What they ask for in the next 30 days on the same device counts as yours.</p><p className="link-box">{link}</p><div className="acts">{typeof navigator !== 'undefined' && 'share' in navigator && <button onClick={share}>Share</button>}<button className="ghost" onClick={copy}>Copy link</button><span role="status">{told}</span></div></div>
          <div><h2>You book it for them</h2><p>We write only to you, not to your client.</p><Link className="btn ghost" href={`/homes/${p.slug}/book`} onClick={client}>Choose dates</Link></div></>
          : <p>{we('Your link is off for now. Ask the owners if you would like it back.')}</p>}
        <div><h2>Your stays</h2>{p.stays.length ? <><ul>{p.stays.map((s, i) => <li key={i}><span><b>{dated(s.checkin)} to {dated(s.checkout)}</b><small>{s.status === 'confirmed' && s.checkout <= p.today ? 'Stayed' : STATE[s.status]}</small></span><span>{s.fee !== null ? <><b>{usd(s.fee)}</b><small>{s.paid ? `Paid ${fmt(s.paid)}` : s.checkout <= p.today ? 'To be paid' : 'After the stay'}</small></> : null}</span></li>)}</ul>
          {(paid > 0 || due > 0 || next > 0) && <p>{[due > 0 && `${usd(due)} to be paid`, next > 0 && `${usd(next)} to come`, paid > 0 && `${usd(paid)} paid`].filter(Boolean).join(', ')}.</p>}</> : <p>None yet. They show here as soon as someone asks for dates. {p.opened > 0 && `Your link has been opened ${p.opened} ${p.opened === 1 ? 'time' : 'times'}.`}</p>}</div>
        <p className="small">Keep this page to yourself. Anyone with its address can open it.{p.email && <> Questions? <a href={`mailto:${p.email}`}>{we('Write to the owners')}</a></>}</p>
      </div></main></>;
}
