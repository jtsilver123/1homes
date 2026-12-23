import { PROPERTIES, homesAt, placesOf, propertyOf, type Property } from '@/lib/properties';
import type { SiteData } from '@/lib/types';

/** Each part of a home has its own address, to share and to find in search. */
export const PAGES = { rooms: 'The rooms', building: 'Pools and building', book: 'Dates and prices' } as const;
export type PageId = keyof typeof PAGES;
export const isPage = (p: string): p is PageId => p in PAGES;

export const placeOf = (s: SiteData) => propertyOf(s.settings.home?.property) ?? PROPERTIES[0];
export const pageOf = (s: SiteData, page: PageId) => `/homes/${s.slug}/${page}`;
/** The Cabo page keeps the look of the side the visitor came from. */
export const caboOf = (place: Property, sites: SiteData[]) => place !== PROPERTIES[0] && placesOf(sites).length > 1 ? `${place.path}/cabo` : '/cabo';
/** The front of one side: its only home, or its list. */
export const frontOf = (place: Property, sites: SiteData[]) => placesOf(sites).length > 1 ? place.path : '/';

/** The links along the top. With one home on this side they walk through it. */
export function linksFor(place: Property, sites: SiteData[], site?: SiteData): [string, string][] {
  const here = homesAt(sites, place), one = site ?? (here.length === 1 ? here[0] : undefined);
  return [here.length > 1 ? [frontOf(place, sites), 'All homes'] : [frontOf(place, sites), 'The home'], ...(one ? [[pageOf(one, 'rooms'), 'Rooms'], [pageOf(one, 'building'), 'Pools and building']] as [string, string][] : []), [caboOf(place, sites), 'Cabo']];
}
export const bookFor = (place: Property, sites: SiteData[], site?: SiteData) => {
  const here = homesAt(sites, place), one = site ?? (here.length === 1 ? here[0] : undefined);
  return one ? pageOf(one, 'book') : `${frontOf(place, sites)}#dates`;
};
