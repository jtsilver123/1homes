import { Advisors } from '@/components/guest/Advisors';
import { meta } from '@/components/guest/seo';
import { loadSites } from '@/lib/server/site';
import '../guest.css';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => meta('For travel advisors: private homes in Cabo', 'Book a private home in Cabo San Lucas for your client, direct with the people who own it.', '/advisors');
export default async function Page() { return <Advisors sites={await loadSites()} />; }
