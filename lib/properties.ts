import type { Home, Shot, SiteData } from './types.ts';

/**
 * Every property our homes can be in. Adding one is one entry here: the switch at the top of the site, its pages, the sitemap,
 * the owners' sign-up, the owner side's colours and the choices under Set up all read this list. Homes point to a property by `id`, so never change one in use.
 * The first is the front page. Names are plain facts about where a home is; each look is our own, never the property's logo or branding.
 */
interface Entry {
  id: string;
  /** Short, for the switch; and in full. */
  name: string; full: string;
  /** What the owners say a guest staying there may use. */
  amenities: string;
  /** Photos of exactly those shared places, used with permission. Only places every guest there may use: never a private pool, a logo or a sign. */
  shared: Shot[];
  /** What people who stayed in the building wrote elsewhere: short, exact, credited and linked. About the place only, never staff or services a guest of ours may not get. */
  said?: { site: string; url: string; seen: string; list: readonly { words: string; by: string; when: string; url: string }[] };
  /** Its page. `/` for the first, then one word such as `/hacienda` that no other page uses. */
  path: string;
  /** Where the property sells homes itself: its number in its booking system, and the rooms like ours by number of bedrooms, closest first. Used for the official rate. */
  official?: { hotel: string; /** Its own booking page, which opens on given dates. */ book: string; rooms: Record<number, readonly string[]>; /** What its booking page calls each. */ called: Record<string, string> };
  /** Shown in the footer. Always says we are not part of the property. */
  note: string;
  /** `plain` has straight rows and clean shapes; `arches` has arches and tiles. A new shape is a block under `[data-shape]` in app/guest.css. */
  shape: 'plain' | 'arches';
  /** Colours on the guest pages, over those in app/globals.css. */
  guest: Partial<Record<'linen' | 'ink' | 'mute' | 'line' | 'wood' | 'stone' | 'sea' | 'clay', string>>;
  /** Colours on the owner's side. */
  owner: Record<'ground' | 'ink' | 'sea' | 'clay' | 'soft' | 'sand' | 'line' | 'mute' | 'bar', string>;
}
export const PROPERTIES = [
  {
    id: 'one', name: '1 Homes', full: '1 Homes', path: '/', shape: 'plain',
    amenities: 'The pools and beach at 1 Homes, and the spa and gym at Hacienda Beach Club & Residences.',
    shared: [
      { id: 'beachfront-pool', name: 'Beachfront pool', text: 'At 1 Homes, on Médano Beach.', src: '/shared/beachfront-pool.webp' },
      { id: 'garden-pool', name: 'Garden pool', text: 'At 1 Homes.', src: '/shared/garden-pool.webp' },
      { id: 'spa', name: 'Spa', text: 'At Hacienda Beach Club & Residences.', src: '/shared/spa.webp' },
      { id: 'gym', name: 'Gym', text: 'At Hacienda Beach Club & Residences.', src: '/shared/gym.webp' },
    ],
    said: {
      site: 'Tripadvisor', seen: 'December 2026',
      url: 'https://www.tripadvisor.com/Hotel_Review-g152515-d21267174-Reviews-1_Homes_Preview_Cabo-Cabo_San_Lucas_Los_Cabos_Baja_California.html',
      list: [
        { words: '…views of both the Cabo rocks and the marina.', by: 'mattgrace', when: 'November 2024', url: 'https://www.tripadvisor.com/ShowUserReviews-g152515-d21267174-r983185990-1_Homes_Preview_Cabo-Cabo_San_Lucas_Los_Cabos_Baja_California.html' },
        { words: 'Perfect location near beach and Marina (we do a lot of fishing) and close to the town. … Very quiet and peaceful.', by: 'Booth A', when: 'August 2025', url: 'https://www.tripadvisor.com/ShowUserReviews-g152515-d21267174-r1023710240-1_Homes_Preview_Cabo-Cabo_San_Lucas_Los_Cabos_Baja_California.html' },
        { words: '…the direct beach access—the waves are calm, making it perfect for swimming.', by: 'ID', when: 'July 2025', url: 'https://www.tripadvisor.com/ShowUserReviews-g152515-d21267174-r1021163156-1_Homes_Preview_Cabo-Cabo_San_Lucas_Los_Cabos_Baja_California.html' },
        { words: 'The pool is mostly tranquil and has a great view of the beach.', by: 'VirginiaTraveler2011', when: 'December 2025', url: 'https://www.tripadvisor.com/ShowUserReviews-g152515-d21267174-r1041039989-1_Homes_Preview_Cabo-Cabo_San_Lucas_Los_Cabos_Baja_California.html' },
      ],
    },
    official: { hotel: '7918', book: 'https://www.1hotels.com/book/7918', rooms: { 3: ['H3OVBC', 'H3OVB'] }, called: { H3OVBC: 'Three Bedroom Ocean View Home - Baja Collection', H3OVB: 'Three Bedroom Ocean View Home' } },
    note: 'Not operated by or affiliated with 1 Hotels.',
    guest: {},
    owner: { ground: '#f3f1ea', ink: '#20251d', sea: '#47583a', clay: '#8c5230', soft: '#e4e4d6', sand: '#ece3d3', line: '#cdcdbc', mute: '#575c4e', bar: '#26301f' },
  },
  {
    id: 'hacienda', name: 'Hacienda', full: 'Hacienda Beach Club & Residences', path: '/hacienda', shape: 'arches',
    amenities: 'The pool, beach, spa and gym at Hacienda Beach Club & Residences.',
    shared: [
      { id: 'palm-pool', name: 'Pool', text: '', src: '/shared/palm-pool.webp' },
      { id: 'beach', name: 'Beach', text: 'Médano Beach, in front.', src: '/shared/beach.webp' },
      { id: 'spa', name: 'Spa', text: '', src: '/shared/spa.webp' },
      { id: 'gym', name: 'Gym', text: '', src: '/shared/gym.webp' },
    ],
    note: 'Not operated by or affiliated with Hacienda Beach Club & Residences.',
    guest: { linen: '#fbf4e9', ink: '#33201a', mute: '#6d574b', line: '#e2cdb6', wood: '#6f3120', stone: '#efdac2', sea: '#23566b', clay: '#a4472a' },
    owner: { ground: '#fbf4ea', ink: '#33201a', sea: '#23566b', clay: '#a4472a', soft: '#f1e2d0', sand: '#f7dfcf', line: '#e0ccb6', mute: '#6d574b', bar: '#6b2f1f' },
  },
] as const satisfies readonly Entry[];
export type Property = typeof PROPERTIES[number];
export type PropertyId = Property['id'];
/** A property's colours as the style of the element around a page. */
export const colours = (c: object = {}) => Object.fromEntries(Object.entries(c).map(([k, v]) => [`--${k}`, v]));
/** Where to look up what the building asks for a home of this size, if we can. */
export function officialRooms(h: Pick<Partial<Home>, 'property' | 'bedrooms'>): { hotel: string; rooms: readonly string[]; called: Record<string, string> } | undefined {
  const o = (propertyOf(h.property) as Entry | undefined)?.official, rooms = o?.rooms[h.bedrooms ?? 0];
  return o && rooms ? { hotel: o.hotel, rooms, called: o.called } : undefined;
}
/** The property's own booking page for a home like this on these dates, so an owner can see the price for themselves. */
export function officialPage(h: Pick<Partial<Home>, 'property' | 'bedrooms'>, checkin: string, checkout: string, code?: string | null): string | undefined {
  const o = (propertyOf(h.property) as Entry | undefined)?.official, room = code || officialRooms(h)?.rooms[0];
  return o && room ? `${o.book}?${new URLSearchParams({ adults: '2', children: '0', startDate: checkin, endDate: checkout, roomTypeCode: room, exactMatchOnly: 'false', language: 'en', sort: 'low' })}` : undefined;
}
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
