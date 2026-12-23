import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Later } from '@/components/guest/Front';
import { HomePage } from '@/components/guest/HomePage';
import { PAGES, isPage } from '@/components/guest/pages';
import { meta } from '@/components/guest/seo';
import { amenitiesOf } from '@/lib/properties';
import { loadSite, loadSites } from '@/lib/server/site';
import { homeOf } from '@/lib/site';
import '../../../guest.css';

interface Props { params: Promise<{ slug: string; page: string }> }
export const dynamic = 'force-dynamic';

export async function generateMetadata(p: Props): Promise<Metadata> {
  const { slug, page } = await p.params, site = isPage(page) ? await loadSite(slug) : null;
  if (!site || !isPage(page)) return {};
  const h = homeOf(site.settings);
  return meta(`${PAGES[page]}: ${h.name}, ${h.area}`, { rooms: `${h.beds} ${h.inside}`, building: `${amenitiesOf(h)} ${h.nearby}`, book: `See which dates are free and the full price at ${h.name}. Book direct with the owners.` }[page].trim(), `/homes/${slug}/${page}`, h.photos[page === 'rooms' ? 1 : 0]?.src);
}

export default async function Page(p: Props) {
  const { slug, page } = await p.params;
  if (!isPage(page)) notFound();
  const [site, all] = await Promise.all([loadSite(slug), loadSites()]);
  if (site === null) notFound();
  return site ? <HomePage key={site.id} site={site} sites={all ?? [site]} page={page} /> : <Later slug={slug} page={page} />;
}
