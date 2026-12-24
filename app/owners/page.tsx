import { notFound } from 'next/navigation';
import { OPEN } from '@/lib/phase';
import { Owners } from '@/phase2/owners/Owners';
import { meta } from '@/components/guest/seo';
import { loadSites } from '@/lib/server/site';
import '../guest.css';
import '@/phase2/owners/owners.css';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => !OPEN ? {} : meta('For owners: rent your Cabo home direct, no monthly fee', 'Direct bookings, Airbnb and Vrbo in one calendar, AI that helps with the work, and a private community of owners. Homes join by approval.', '/owners');
export default async function Page() { if (!OPEN) notFound(); return <Owners sites={await loadSites()} />; }
