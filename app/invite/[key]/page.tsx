import type { Metadata } from 'next';
import { Invitation } from '@/components/guest/Invitation';
import '../../guest.css';
import '../../stay.css';

export const metadata: Metadata = { title: 'You are invited', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default async function Page({ params }: { params: Promise<{ key: string }> }) { return <Invitation id={(await params).key} />; }
