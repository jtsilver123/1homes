import 'server-only';
import type { Metadata } from 'next';
import { siteUrl } from '@/lib/server/site';
import { guideOf, type Guide } from '@/lib/guides';
import { BRAND, homeOf } from '@/lib/site';
import type { SiteData } from '@/lib/types';
import { placeOf } from './pages';

/** A full address, or nothing for photos kept inside the page. */
const full = (path: string) => /^https?:/.test(path) ? path : path[0] === '/' && siteUrl() ? siteUrl() + path : undefined;

/** Search cuts a description near 160 letters, so end on a whole word. */
const clip = (s: string, n = 158) => s.length > n ? s.slice(0, n).replace(/[\s,.;:]+\S*$/, '') + '…' : s;

export function meta(title: string, about: string, path: string, image = '/shared/beach.webp'): Metadata {
  const description = clip(about.trim());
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
  return meta(`${h.name}${h.bedrooms ? `: ${h.bedrooms}-bedroom home` : ''}${h.name.includes(h.area) ? '' : `, ${h.area}`}`, `${clip(about, 120)} Book direct with the owners.`.trim(), path, path === '/' && h.name === BRAND ? '/brand/preview.jpg' : h.photos[0]?.src);
}

/** The same facts the page shows, in the form search engines read. */
export function HomeLd({ site: s, path }: { site: SiteData; path: string }) {
  const h = homeOf(s.settings), n = (value: number) => value || undefined;
  const ld = {
    '@context': 'https://schema.org', '@type': 'VacationRental', identifier: s.slug, name: h.name, description: h.intro || h.tagline || undefined,
    url: full(path), image: h.photos.map(p => full(p.src)).filter(Boolean),
    address: { '@type': 'PostalAddress', addressLocality: h.area.split(',').pop()!.trim(), addressRegion: 'Baja California Sur', addressCountry: 'MX' },
    containedInPlace: { '@type': 'Place', name: placeOf(s).full },
    containsPlace: {
      '@type': 'Accommodation', additionalType: 'EntirePlace', numberOfBedrooms: n(h.bedrooms), numberOfBathroomsTotal: n(h.bathrooms),
      occupancy: { '@type': 'QuantitativeValue', value: s.settings.maxGuests },
      bed: h.bedCount ? { '@type': 'BedDetails', numberOfBeds: h.bedCount } : undefined,
      floorSize: h.sqft ? { '@type': 'QuantitativeValue', value: h.sqft, unitCode: 'FTK' } : undefined,
    },
  };
  return <Ld data={ld} />;
}
const Ld = ({ data }: { data: object }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;

/** Who we are, on the front page only. */
export const SiteLd = () => <Ld data={{ '@context': 'https://schema.org', '@type': 'WebSite', name: BRAND, url: full('/'), publisher: { '@type': 'Organization', name: BRAND, url: full('/'), logo: full('/brand/icon-512.png') } }} />;

export const guideMeta = (slug: string) => { const g = guideOf(slug); return g ? meta(g.title, g.about, `/cabo/${slug}`, g.photo?.src) : {}; };
export function GuideLd({ guide: g }: { guide: Guide }) {
  const url = full(`/cabo/${g.slug}`), us = { '@type': 'Organization', name: BRAND, url: full('/') };
  return <><Ld data={{ '@context': 'https://schema.org', '@type': 'Article', headline: g.h1, description: g.about, url, mainEntityOfPage: url, dateModified: g.checked, author: us, publisher: us, image: g.photo && full(g.photo.src) }} />
    <Ld data={{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Around Cabo', '/cabo'], [g.h1, `/cabo/${g.slug}`]].map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: full(p) })) }} /></>;
}
