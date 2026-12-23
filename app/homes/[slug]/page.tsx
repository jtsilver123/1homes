import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Later } from '@/components/guest/Front';
import { HomePage } from '@/components/guest/HomePage';
import { HomeLd, homeMeta } from '@/components/guest/seo';
import { pathOf } from '@/lib/properties';
import { loadSite, loadSites } from '@/lib/server/site';
import '../../guest.css';

interface Props { params: Promise<{ slug: string }> }
export const dynamic = 'force-dynamic';
const load = async (p: Props) => { const { slug } = await p.params, [site, all] = await Promise.all([loadSite(slug), loadSites()]); return { slug, site, all, path: site ? pathOf(site, all ?? []) : '/' }; };

export async function generateMetadata(p: Props): Promise<Metadata> {
  const { site, path } = await load(p);
  return site ? homeMeta(site, path) : {};
}

export default async function Page(p: Props) {
  const { slug, site, all, path } = await load(p);
  if (site === null) notFound();
  return site ? <><HomeLd site={site} path={path} /><HomePage key={site.id} site={site} sites={all ?? [site]} /></> : <Later key={slug} slug={slug} />;
}
