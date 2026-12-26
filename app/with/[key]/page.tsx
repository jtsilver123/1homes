import type { Metadata } from 'next';
import { Sent } from '@/components/guest/Partner';
import '../../guest.css';
import '../../stay.css';

export const metadata: Metadata = { title: 'A private condo in Cabo', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default async function Page({ params }: { params: Promise<{ key: string }> }) { return <Sent id={(await params).key} />; }
