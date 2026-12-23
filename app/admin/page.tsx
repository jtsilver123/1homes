import type { Metadata } from 'next';
import { AdminApp } from '@/components/admin/AdminApp';
import { SITE } from '@/lib/site';
import './admin.css';

export const metadata: Metadata = { title: `Owner admin, ${SITE.home.name}`, robots: { index: false } };

// The page itself holds no private data. Every read and write goes to Supabase with the
// owner's own sign-in, and the database's access rules decide what comes back.
export default function Page() { return <div id="admin"><AdminApp /></div>; }
