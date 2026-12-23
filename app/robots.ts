import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/server/site';

export const dynamic = 'force-dynamic';
/** Demo mode holds sample homes, so it stays out of search. Search engines and AI assistants may both read the rest.
    Private pages say noindex themselves. Do not block them here, or a search engine never sees that. */
export default function robots(): MetadataRoute.Robots {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return { rules: { userAgent: '*', disallow: '/' } };
  return { rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/calendar/', '/schedule/'] }, ...(siteUrl() && { sitemap: `${siteUrl()}/sitemap.xml` }) };
}
