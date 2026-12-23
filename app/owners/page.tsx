import { Owners } from '@/components/guest/Owners';
import { meta } from '@/components/guest/seo';
import '../guest.css';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => meta('List your home in Cabo', 'For owners of private homes in Cabo: direct bookings and channel calendars in one place, and a private community of owners.', '/owners');
export default function Page() { return <Owners />; }
