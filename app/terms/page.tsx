import { Legal } from '@/components/guest/Legal';
import { meta } from '@/components/guest/seo';
import { TERMS } from '@/lib/legal';
import { BRAND } from '@/lib/site';
import { loadSites } from '@/lib/server/site';
import '../guest.css';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => meta(`${TERMS.title}, ${BRAND}`, TERMS.about, TERMS.path);
export default async function Page() { return <Legal page="terms" sites={await loadSites()} />; }
