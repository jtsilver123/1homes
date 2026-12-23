import type { Metadata } from 'next';
import { Jobs } from '@/components/admin/Jobs';
import { BRAND } from '@/lib/site';
import '../admin/admin.css';

export const metadata: Metadata = { title: `Your jobs, ${BRAND}`, robots: { index: false }, referrer: 'same-origin' };
/** For a cleaner or local manager. The database decides what they see. */
export default function Page() { return <div id="admin"><Jobs /></div>; }
