'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { homesAt, placesOf, propertyOf, type PropertyId } from '@/lib/properties';
import { BRAND } from '@/lib/site';
import { store } from '@/lib/store';
import type { SiteData } from '@/lib/types';
import { Browse } from './Browse';
import { Demo, Header, Note } from './Frame';
import { HomePage } from './HomePage';
import type { PageId } from './pages';

/** One property's homes: the home itself while there is one, or the list. The switch shows once two properties have homes. */
export function Front({ sites, at }: { sites: SiteData[]; at?: PropertyId }) {
  const places = placesOf(sites), place = at ? propertyOf(at)! : places[0], here = homesAt(sites, place);
  if (!here.length) return sites.length ? <NoHome /> : <Note title="No homes are open right now"><p>Please come back soon.</p></Note>;
  return here.length > 1 ? <Browse key={place.id} sites={here} all={sites} place={place} /> : <HomePage key={here[0].id} site={here[0]} sites={sites} />;
}

export const NoHome = () => <Note title="We cannot find this page"><p>The link may be wrong, or this home is not taking guests right now.</p><Link className="btn" href="/">Go to the front page</Link></Note>;

/** Loads in the browser: in demo mode the homes live there, and otherwise our server could not reach the database. */
export function Later({ slug, at, page }: { slug?: string; at?: PropertyId; page?: PageId }) {
  const [sites, setSites] = useState<SiteData[] | null>(), one = sites?.find(s => s.slug === slug);
  useEffect(() => { store.getSites().then(setSites, () => setSites(null)); }, []);
  if (sites === null) return <Note title="This page did not load"><p>Please refresh in a moment.</p></Note>;
  if (!sites) return <><Demo /><Header /><main className="g-wait" aria-busy="true"><h1 className="g-vh">{BRAND}</h1><p className="g-vh" role="status">Loading</p></main></>;
  return slug === undefined ? <Front sites={sites} at={at} /> : one ? <HomePage key={one.id} site={one} sites={sites} page={page} /> : <NoHome />;
}
