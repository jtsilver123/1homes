import 'server-only';
import { cache } from 'react';
import { supabase } from './db.ts';
import type { SiteData } from '../types.ts';

/** What any visitor may see, loaded with the page so the real name and photos are there from the start. */
export const loadSite = cache(async (): Promise<SiteData | undefined> => {
  const { url, key } = supabase();
  if (!url) return;
  try {
    const r = await fetch(`${url}/rest/v1/rpc/get_site`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(5000), headers: { apikey: key, 'content-type': 'application/json' }, body: '{}' });
    if (r.ok) return await r.json() as SiteData;
  } catch (e) { console.error(e); }
});
