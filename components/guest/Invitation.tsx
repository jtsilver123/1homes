'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { dated, errorText, fmt, usd } from '@/lib/format';
import { invited } from '@/lib/invite';
import { today } from '@/lib/pricing';
import { store } from '@/lib/store';
import type { OpenInvite } from '@/lib/types';
import { Demo, Header, Note, Photo } from './Frame';

/** A personal invitation: a guest to book direct, or an owner to bring their home here. */
export function Invitation({ id }: { id: string }) {
  const [i, setI] = useState<OpenInvite | null>(), [error, setError] = useState('');
  useEffect(() => { store.openInvite(id, new URLSearchParams(location.search).has('look')).then(x => { if (x) { invited.set(id); invited.keep(x.kind === 'guest' && x.checkin && x.checkout ? { home: x.slug, in: x.checkin, out: x.checkout, from: x.sender, until: x.held, rate: x.rate && Number(x.rate) } : null); } setI(x); }, e => setError(errorText(e))); }, [id]);
  if (error) return <Note title="Your invitation did not load"><p>{error} Refreshing the page may help.</p></Note>;
  if (i === undefined) return <><Demo /><Header /><main className="wait" aria-busy="true"><p className="vh" role="status">Opening your invitation</p></main></>;
  if (!i) return <Note title="This invitation has ended"><p>Ask the person who sent it for a new one. You are still welcome to look around.</p><Link className="btn" href="/">See the site</Link></Note>;
  const guest = i.kind === 'guest', suits = guest && i.checkin && i.checkout && i.checkin >= today();
  return <>
    <Demo />
    <main className="invite"><div className="art"><Photo shot={i.home?.photo ? { id: 'cover', name: i.home.name, text: '', src: i.home.photo } : undefined} alt="" eager /></div>
      <div className="letter"><p className="where">{guest ? i.home?.name : 'By invitation'}</p>
        <h1>{i.name}, {guest ? 'come and stay' : 'join our community of owners in Cabo'}</h1>
        {i.note && <p className="said">{i.note}</p>}<p className="from">{i.sender}</p>
        {suits && <p>{i.held ? `${dated(i.checkin!)} to ${dated(i.checkout!)} is held for you until ${fmt(i.held)}.` : `${i.sender} suggested ${dated(i.checkin!)} to ${dated(i.checkout!)}.`} {i.rate ? <>For these dates your rate is {usd(Number(i.rate))} a night.</> : 'You can choose other dates.'}</p>}
        {guest && i.checkin && !suits && <p>The dates suggested have passed. You can choose others.</p>}
        {!guest && <p>A small number of private homes, each chosen with care. One place for every booking, and a private community of owners. You can join the community without renting your home.</p>}
        <Link className="btn" href={guest ? `/homes/${i.slug}${suits ? `/book?in=${i.checkin}&out=${i.checkout}` : ''}` : '/join'}>{guest ? suits ? i.held ? 'See your dates' : 'See dates and prices' : 'See the home' : 'Accept the invitation'}</Link>
        <p className="small">{guest ? 'You book direct with the owners.' : 'We confirm each owner, and look at each home before guests see it.'}</p>
      </div></main>
  </>;
}
