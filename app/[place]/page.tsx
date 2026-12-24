import { OPEN } from '@/lib/phase';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Front, Later } from '@/components/guest/Front';
import { HomeLd, homeMeta, meta } from '@/components/guest/seo';
import { PROPERTIES, homesAt, pathOf } from '@/lib/properties';
import { loadSites } from '@/lib/server/site';
import { BRAND } from '@/lib/site';
import '../guest.css';

interface Props { params: Promise<{ place: string }> }
export const dynamic = 'force-dynamic';
/** The homes at one property, at the address lib/properties.ts gives it. */
const load = async (p: Props) => { const { place } = await p.params, at = OPEN ? PROPERTIES.find(x => x.path === `/${place}`) : undefined, sites = at ? await loadSites() : undefined; return { at, sites, here: homesAt(sites ?? [], at) }; };

export async function generateMetadata(p: Props): Promise<Metadata> {
  const { at, sites, here } = await load(p);
  if (!at || !here.length) return {};
  return here.length === 1 ? homeMeta(here[0], pathOf(here[0], sites!)) : meta(`Private homes at ${at.full}, Cabo: ${BRAND}`, `Private homes at ${at.full} in Cabo, each chosen by us. Choose your dates and book direct with the owners.`, at.path, here[0].settings.home?.photos?.[0]?.src);
}

export default async function Page(p: Props) {
  const { at, sites, here } = await load(p);
  if (!at || (sites && !here.length)) notFound();
  return sites ? <>{here.length === 1 && <HomeLd site={here[0]} path={pathOf(here[0], sites)} />}<Front sites={sites} at={at.id} /></> : <Later at={at.id} />;
}
