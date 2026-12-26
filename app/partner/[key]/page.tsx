import type { Metadata } from 'next';
import { PartnerPage } from '@/components/guest/Partner';
import '../../guest.css';
import '../../stay.css';

// The address is private, so it is kept out of search and not passed on to other sites.
export const metadata: Metadata = { title: 'Your partner page', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default async function Page({ params }: { params: Promise<{ key: string }> }) { return <PartnerPage id={(await params).key} />; }
