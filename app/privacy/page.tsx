import { Legal } from '@/components/guest/Legal';
import { meta } from '@/components/guest/seo';
import { PRIVACY } from '@/lib/legal';
import { BRAND } from '@/lib/site';
import { loadSites } from '@/lib/server/site';
import '../guest.css';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => meta(`${PRIVACY.title}, ${BRAND}`, PRIVACY.about, PRIVACY.path);
export default async function Page() { return <Legal page="privacy" sites={await loadSites()} />; }
