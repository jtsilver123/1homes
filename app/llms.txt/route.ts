import { OPEN } from '@/lib/phase';
import { GUIDES } from '@/lib/guides';
import { pathOf } from '@/lib/properties';
import { loadSites, siteUrl } from '@/lib/server/site';
import { BRAND, factsOf, homeOf } from '@/lib/site';

export const dynamic = 'force-dynamic';
/** A short plain index some AI assistants look for. Google does not use it. Only what the pages already say; empty in demo mode. */
export async function GET() {
  const at = siteUrl();
  if (!at || !process.env.NEXT_PUBLIC_SUPABASE_URL) return new Response('Not found', { status: 404 });
  const sites = await loadSites() ?? [], line = (name: string, path: string, about: string) => `- [${name}](${at}${path}): ${about.replace(/\s+/g, ' ').trim()}`;
  return new Response([
    `# ${BRAND}`, '', `> ${OPEN ? 'Private homes in Cabo San Lucas, Mexico, rented by the people who own them' : 'A private condo in Cabo San Lucas, Mexico, rented by the people who own it'}. Guests choose dates, see the price and book direct with the owners.` + (OPEN ? ' We approve each home before it is shown.' : ''), '',
    OPEN ? '## Homes' : '## The home', '', ...sites.map(s => { const h = homeOf(s.settings); return line(`${h.name}, ${h.area}`, pathOf(s, sites), `${factsOf(s.settings).map(f => f.join(' ')).join(', ')}. ${h.tagline}`); }), '',
    '## Cabo guides', '', ...GUIDES.map(g => line(g.h1, `/cabo/${g.slug}`, g.about)), '',
    '## More', '', line('Around Cabo', '/cabo', 'What to see, and when to come.'), ...OPEN ? [line('For owners', '/owners', 'List a home, or join the private community of owners.')] : [], line('For travel advisors', '/advisors', 'Book a home for a client.'), '',
  ].join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
