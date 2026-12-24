import { OPEN } from '@/lib/phase';
import { notFound } from 'next/navigation';
import { CaboPage } from '@/components/guest/CaboPage';
import { PROPERTIES } from '@/lib/properties';
import { loadSites } from '@/lib/server/site';
import '../../guest.css';

// The same page as /cabo in this property's look, so search engines are pointed at that one.
export { generateMetadata } from '../../cabo/page';
export const dynamic = 'force-dynamic';
export default async function Page({ params }: { params: Promise<{ place: string }> }) {
  const { place } = await params, at = OPEN ? PROPERTIES.find(p => p.path === `/${place}`) : undefined;
  if (!at) notFound();
  return <CaboPage sites={await loadSites()} at={at.id} />;
}
