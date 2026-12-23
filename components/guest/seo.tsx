import 'server-only';
import type { Metadata } from 'next';
import { siteUrl } from '@/lib/server/site';
import { BRAND, homeOf } from '@/lib/site';
import type { SiteData } from '@/lib/types';

/** A full address, or nothing for photos kept inside the page. */
const full = (path: string) => /^https?:/.test(path) ? path : path[0] === '/' && siteUrl() ? siteUrl() + path : undefined;

export function meta(title: string, description: string, path: string, image?: string): Metadata {
  const url = full(path), pic = image && full(image);
  return {
    title, description, ...(url && { alternates: { canonical: url } }),
    openGraph: { type: 'website', siteName: BRAND, title, description, url, ...(pic && { images: [{ url: pic }] }) },
    twitter: { card: pic ? 'summary_large_image' : 'summary' },
  };
}

/** `path`: the one address search engines should keep for this home. */
export function homeMeta(s: SiteData, path: string) {
  const h = homeOf(s.settings), about = h.tagline || h.intro;
  return meta(h.name.includes(h.area) ? h.name : `${h.name}, ${h.area}`, `${about.length > 120 ? about.slice(0, 120).replace(/\s+\S*$/, '') + '…' : about} Book direct with the owners.`.trim(), path, h.photos[0]?.src);
}

/** The same facts the page shows, in the form search engines read. */
export function HomeLd({ site: s, path }: { site: SiteData; path: string }) {
  const h = homeOf(s.settings), n = (value: number) => value || undefined;
  const ld = {
    '@context': 'https://schema.org', '@type': 'VacationRental', identifier: s.slug, name: h.name, description: h.intro || h.tagline || undefined,
    url: full(path), image: h.photos.map(p => full(p.src)).filter(Boolean),
    address: { '@type': 'PostalAddress', addressLocality: h.area.split(',').pop()!.trim(), addressRegion: 'Baja California Sur', addressCountry: 'MX' },
    containsPlace: {
      '@type': 'Accommodation', additionalType: 'EntirePlace', numberOfBedrooms: n(h.bedrooms), numberOfBathroomsTotal: n(h.bathrooms),
      occupancy: { '@type': 'QuantitativeValue', maxValue: s.settings.maxGuests },
      floorSize: h.sqft ? { '@type': 'QuantitativeValue', value: h.sqft, unitCode: 'FTK' } : undefined,
    },
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />;
}
