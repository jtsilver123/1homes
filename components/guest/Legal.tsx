'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PRIVACY, TERMS, UPDATED } from '@/lib/legal';
import { PROPERTIES } from '@/lib/properties';
import { BRAND } from '@/lib/site';
import { store } from '@/lib/store';
import type { SiteData } from '@/lib/types';
import { Page, Title } from './Frame';
import { bookFor, linksFor } from './pages';

/** The terms or the privacy page. It reads without the homes, so it still opens if they did not load. The address to write to is the one the home's owners set. */
export function Legal({ page, sites }: { page: 'terms' | 'privacy'; sites?: SiteData[] }) {
  const [list, setList] = useState(sites ?? []), place = PROPERTIES[0], [w, other] = page === 'terms' ? [TERMS, PRIVACY] : [PRIVACY, TERMS];
  useEffect(() => { if (!sites) store.getSites().then(setList, () => {}); }, [sites]);
  const email = (list.find(s => s.settings.ours) ?? list[0])?.settings.contactEmail;
  return <Page place={place} sites={list} links={linksFor(place, list)} book={list.length ? bookFor(place, list) : undefined} foot={{ email }}>
    <Title over={BRAND}>{w.title}</Title>
    <div className="say">
      <section><p>{w.lead}</p></section>
      {w.parts.map(s => <section key={s.h}><h2>{s.h}</h2>{s.p?.map(t => <p key={t}>{t}</p>)}
        {s.list && <dl>{s.list.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>}</section>)}
      <section><h2>Questions</h2><p>{email ? <>Write to us at <a href={`mailto:${email}`}>{email}</a>.</> : 'Reply to any email we sent you about your stay.'}</p></section>
      <footer><p>Last updated <time dateTime={UPDATED}>{new Date(UPDATED + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}</time>. See also: <Link href={other.path}>{other.title}</Link>.</p></footer>
    </div>
  </Page>;
}
