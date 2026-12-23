import { CaboPage } from '@/components/guest/CaboPage';
import { meta } from '@/components/guest/seo';
import { loadSites } from '@/lib/server/site';
import '../guest.css';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => meta('What to do in Cabo San Lucas, and when to come', 'The arch, humpback whales, Médano Beach, the marina and San José del Cabo, and what each part of the year is like.', '/cabo', '/cabo/arch.webp');
export default async function Page() { return <CaboPage sites={await loadSites()} />; }
