'use client';
import { useEffect, useState } from 'react';
import { propertyOf, type PropertyId } from '@/lib/properties';
import { store } from '@/lib/store';
import type { SiteData } from '@/lib/types';
import { Cabo } from './Cabo';
import { Page, Title } from './Frame';
import { Next } from './HomePage';
import { Guides } from './Guide';
import { bookFor, linksFor } from './pages';

/** Around Cabo. It reads without the homes, so it still opens if they did not load. */
export function CaboPage({ sites, at = 'one' }: { sites?: SiteData[]; at?: PropertyId }) {
  const [list, setList] = useState(sites ?? []), place = propertyOf(at)!;
  useEffect(() => { if (!sites) store.getSites().then(setList, () => {}); }, [sites]);
  return <Page place={place} sites={list} links={linksFor(place, list)} book={list.length ? bookFor(place, list) : undefined}><Title over="Baja California Sur">Around Cabo</Title><Cabo /><Guides place={place} sites={list} />{list.length > 0 && <Next to={bookFor(place, list)} name="Dates and prices" />}</Page>;
}
