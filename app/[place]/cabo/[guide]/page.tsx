import { OPEN } from '@/lib/phase';
import { notFound } from 'next/navigation';
import { GuidePage } from '@/components/guest/Guide';
import { guideMeta } from '@/components/guest/seo';
import { guideOf } from '@/lib/guides';
import { PROPERTIES } from '@/lib/properties';
import { loadSites } from '@/lib/server/site';
import '../../../guest.css';

// The same guide in this property's look, so search engines are pointed at the one under /cabo.
export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ place: string; guide: string }> };
export const generateMetadata = async ({ params }: Props) => guideMeta((await params).guide);
export default async function Page({ params }: Props) {
  const { place, guide } = await params, at = OPEN ? PROPERTIES.find(p => p.path === `/${place}`) : undefined, g = guideOf(guide);
  if (!at || !g) notFound();
  return <GuidePage guide={g} sites={await loadSites()} at={at.id} />;
}
