import type { Home, SiteData } from './types.ts';

/** The places our homes are in. `amenities` is what the owners say a guest staying there may use. Names are plain facts about where a home is; each look is our own, never the property's logo or branding. The first is the front page. */
export const PROPERTIES = [
  { id: 'one', name: '1 Homes', full: '1 Homes', amenities: 'The pools and beach at 1 Homes, and the spa and gym at Hacienda Beach Club & Residences.', path: '/', note: 'Not operated by or affiliated with 1 Hotels.' },
  { id: 'hacienda', name: 'Hacienda', full: 'Hacienda Beach Club & Residences', amenities: 'The pool, beach, spa and gym at Hacienda Beach Club & Residences.', path: '/hacienda', note: 'Not operated by or affiliated with Hacienda Beach Club & Residences.' },
] as const;
export type Property = typeof PROPERTIES[number];
export type PropertyId = Property['id'];
export const propertyOf = (id?: string | null) => PROPERTIES.find(p => p.id === id);

/** What a guest may use outside the home: what comes with the property, then anything this home adds. */
export const amenitiesOf = (h: Pick<Partial<Home>, 'property' | 'amenities'>) => [propertyOf(h.property)?.amenities, h.amenities].filter(Boolean).join(' ');

type Placed = Pick<SiteData, 'settings'>;
/** A home that names no property sits with the first. */
const at = (s: Placed) => propertyOf(s.settings.home?.property) ?? PROPERTIES[0];
export const homesAt = <T extends Placed>(sites: T[], p?: Property) => sites.filter(s => at(s) === p);
/** Properties with a home to show. The switch between them appears at two. */
export const placesOf = (sites: Placed[]) => PROPERTIES.filter(p => homesAt(sites, p).length);
/** Where a home lives: its property's front page while it is the only one there, or its own page. */
export const pathOf = (s: SiteData, sites: SiteData[]) => homesAt(sites, at(s)).length > 1 ? `/homes/${s.slug}` : placesOf(sites).length > 1 ? at(s).path : '/';
/** Photos of what is shared with the building. Everything else in a home's photos, its own pool and terrace included, is private and belongs with the rooms. */
export const isShared = (p: { name: string }) => /\b(shared|building|beach club|lobby|gym|spa)\b/i.test(p.name);
