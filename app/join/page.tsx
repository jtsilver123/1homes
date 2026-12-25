import { notFound } from 'next/navigation';
import { OPEN } from '@/lib/phase';
import type { Metadata } from 'next';
import { Join } from '@/phase2/join/Join';
import { BRAND } from '@/lib/site';
import '../guest.css';
import '@/phase2/join/join.css';

// Reached by invitation or from /owners, so it is kept out of search.
export const generateMetadata = (): Metadata => !OPEN ? {} : ({ title: `Join the owners, ${BRAND}`, robots: { index: false }, referrer: 'same-origin' });
export default function Page() { if (!OPEN) notFound(); return <Join />; }
