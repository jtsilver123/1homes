import type { Metadata } from 'next';
import { AdminApp } from '@/components/admin/AdminApp';
import { BRAND } from '@/lib/site';
import './admin.css';

export const metadata: Metadata = { title: `Admin, ${BRAND}`, robots: { index: false } };

// The page itself holds no private data. Every read and write goes to Supabase with the
// person's own sign-in, and the database's access rules decide what comes back.
export default function Page() { return <div id="admin"><AdminApp /></div>; }
