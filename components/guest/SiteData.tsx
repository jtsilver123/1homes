'use client';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { ownLink } from '@/lib/invite';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { Settings, SiteData } from '@/lib/types';

interface Value extends SiteData { failed: boolean; refresh(): Promise<void> }
const Context = createContext<Value | null>(null);
export const useSiteData = () => useContext(Context)!;
export const useHome = () => homeOf(useSiteData().settings);
export const fromRate = (s: Settings) => Math.min(s.baseRate, ...s.seasons.map(x => x.rate));

/** Homes the server could not load, or the demo's, read in the browser instead. */
export function useSites(given: SiteData[] | null | undefined) {
  const [sites, setSites] = useState(given ?? []);
  useEffect(() => { if (!given) store.getSites().then(setSites, () => {}); }, [given]);
  return sites;
}

/** One home's rates, terms and taken dates, shared by the calendar and the text around it. */
export function SiteDataProvider({ site, children }: { site: SiteData; children: ReactNode }) {
  const [data, setData] = useState(site), [failed, setFailed] = useState(false);
  useLayoutEffect(() => ownLink.note(site.slug), [site.slug]); // before the calendar tidies the address
  const refresh = useCallback(async () => {
    try { const s = await store.getSite(site.slug); if (s) setData(s); setFailed(!s); } catch { setFailed(true); }
  }, [site.slug]);
  return <Context value={{ ...data, failed, refresh }}>{children}</Context>;
}
