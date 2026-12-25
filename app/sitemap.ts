import { OPEN } from '@/lib/phase';
import type { MetadataRoute } from 'next';
import { PAGES } from '@/components/guest/pages';
import { GUIDES } from '@/lib/guides';
import { pathOf, placesOf } from '@/lib/properties';
import { loadSites, siteUrl } from '@/lib/server/site';

export const dynamic = 'force-dynamic';
/** A home alone at its property is that property's page, so it is listed once. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const at = siteUrl(), sites = await loadSites();
  return at && process.env.NEXT_PUBLIC_SUPABASE_URL ? [...new Set(['/', ...(sites ? [...placesOf(sites).slice(1).map(p => p.path), ...sites.flatMap(s => [pathOf(s, sites), ...Object.keys(PAGES).map(p => `/homes/${s.slug}/${p}`)])].filter(p => p !== '/') : []), '/cabo', ...OPEN ? ['/owners'] : [], '/advisors', '/terms', '/privacy'])].map(p => ({ url: at + p } as MetadataRoute.Sitemap[number])).concat(GUIDES.map(g => ({ url: `${at}/cabo/${g.slug}`, lastModified: g.checked }))) : [];
}
