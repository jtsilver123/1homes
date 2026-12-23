import type { Metadata } from 'next';
import { Stay } from '@/components/guest/Stay';
import '../../guest.css';
import '../../stay.css';

// The address is private, so it is kept out of search and not passed on to other sites.
export const metadata: Metadata = { title: 'Your stay', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default async function Page({ params }: { params: Promise<{ key: string }> }) { return <Stay id={(await params).key} />; }
