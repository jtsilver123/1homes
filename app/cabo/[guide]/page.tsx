import { notFound } from 'next/navigation';
import { GuidePage } from '@/components/guest/Guide';
import { GuideLd, guideMeta } from '@/components/guest/seo';
import { guideOf } from '@/lib/guides';
import { loadSites } from '@/lib/server/site';
import '../../guest.css';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ guide: string }> };
export const generateMetadata = async ({ params }: Props) => guideMeta((await params).guide);
export default async function Page({ params }: Props) {
  const g = guideOf((await params).guide);
  if (!g) notFound();
  return <><GuideLd guide={g} /><GuidePage guide={g} sites={await loadSites()} /></>;
}
