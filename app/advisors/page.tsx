import { Advisors } from '@/components/guest/Advisors';
import { meta } from '@/components/guest/seo';
import { loadSites } from '@/lib/server/site';
import { OPEN } from '@/lib/phase';
import '../guest.css';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => meta(OPEN ? 'Cabo for travel advisors and wedding planners' : 'Cabo condo for travel advisors and wedding planners', OPEN ? 'Book a private home in Cabo San Lucas for a client or a wedding family, direct with the people who own it. How it works, and how you are paid.' : 'Book a three-bedroom condo in Cabo San Lucas for a client or a wedding family of up to 8, direct with the owners. How it works, and how you are paid.', '/advisors');
export default async function Page() { return <Advisors sites={await loadSites()} />; }
