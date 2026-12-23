import type { Metadata } from 'next';
import { Front, Later } from '@/components/guest/Front';
import { HomeLd, homeMeta, meta, SiteLd } from '@/components/guest/seo';
import { homesAt, pathOf, placesOf } from '@/lib/properties';
import { loadSites } from '@/lib/server/site';
import { BRAND } from '@/lib/site';
import './guest.css';

// Loaded per visit, so a new photo, rate or booking shows at once.
export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const sites = await loadSites(), here = homesAt(sites ?? [], placesOf(sites ?? [])[0]);
  if (here.length === 1) return homeMeta(here[0], pathOf(here[0], sites!));
  return meta(sites?.length ? `${BRAND}: private homes to rent from their owners` : BRAND, 'A small number of private homes in Cabo, each chosen by us. Choose your dates and book direct with the owners.', '/', sites?.map(s => s.settings.home?.photos?.[0]?.src).find(Boolean));
}

export default async function Page() {
  const sites = await loadSites(), here = homesAt(sites ?? [], placesOf(sites ?? [])[0]);
  return sites ? <><SiteLd />{here.length === 1 && <HomeLd site={here[0]} path={pathOf(here[0], sites)} />}<Front sites={sites} /></> : <Later />;
}
