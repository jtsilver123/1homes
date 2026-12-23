import type { Metadata } from 'next';
import { Connect } from '@/components/admin/Connect';
import { BRAND } from '@/lib/site';
import '../admin/admin.css';

export const metadata: Metadata = { title: `Connect your assistant, ${BRAND}`, robots: { index: false }, referrer: 'no-referrer' };
export default function Page() { return <div id="admin"><Connect /></div>; }
