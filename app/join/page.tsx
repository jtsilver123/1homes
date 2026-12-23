import type { Metadata } from 'next';
import { Join } from '@/components/join/Join';
import { BRAND } from '@/lib/site';
import '../guest.css';
import '../join.css';

// Reached by invitation or from /owners, so it is kept out of search.
export const metadata: Metadata = { title: `Join the owners, ${BRAND}`, robots: { index: false }, referrer: 'same-origin' };
export default function Page() { return <Join />; }
