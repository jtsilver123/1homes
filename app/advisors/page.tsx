import { Advisors } from '@/components/guest/Advisors';
import { meta } from '@/components/guest/seo';
import { loadSites } from '@/lib/server/site';
import { OPEN } from '@/lib/phase';
import '../guest.css';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => meta(OPEN ? 'For travel advisors: private homes in Cabo' : 'For travel advisors: a private condo in Cabo', `Book a private ${OPEN ? 'home' : 'condo'} in Cabo San Lucas for your client, direct with the people who own it.`, '/advisors');
export default async function Page() { return <Advisors sites={await loadSites()} />; }
