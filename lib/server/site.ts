import 'server-only';
import { cache } from 'react';
import { supabase } from './db.ts';
import type { SiteData } from '../types.ts';
export { siteUrl } from './db.ts';

/** Asks as any visitor would. undefined: no database is connected, or it did not answer. */
async function ask<T>(fn: string, body: object): Promise<T | undefined> {
  const { url, key } = supabase();
  if (!url) return;
  try {
    const r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(5000), headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (r.ok) return await r.json() as T;
    console.error(`${fn} answered ${r.status}`);
  } catch (e) { console.error(e); }
}
/** Every live home, loaded with the page so names and photos are there from the start. */
export const loadSites = cache(() => ask<SiteData[]>('get_sites', {}));
/** One live home; null when there is none at that address. */
export const loadSite = cache((slug: string) => ask<SiteData | null>('get_site', { p_slug: slug }));
