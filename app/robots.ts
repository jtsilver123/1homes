import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/server/site';

export const dynamic = 'force-dynamic';
/** Demo mode holds sample homes, so it stays out of search. */
export default function robots(): MetadataRoute.Robots {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return { rules: { userAgent: '*', disallow: '/' } };
  return { rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/jobs', '/connect', '/api/', '/calendar/'] }, ...(siteUrl() && { sitemap: `${siteUrl()}/sitemap.xml` }) };
}
