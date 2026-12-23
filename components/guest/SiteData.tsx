'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { SITE } from '@/lib/site';
import { store } from '@/lib/store';
import type { SiteData } from '@/lib/types';

interface Value extends SiteData { status: 'loading' | 'ready' | 'failed'; refresh(): Promise<void> }
const Context = createContext<Value | null>(null);
export const useSiteData = () => useContext(Context)!;

/** Live rates, terms and taken dates, shared by the calendar and the text around it. */
export function SiteDataProvider({ initial, children }: { initial?: SiteData; children: ReactNode }) {
  const [data, setData] = useState<SiteData>(initial ?? { settings: SITE.demo, blocks: [] }), [status, setStatus] = useState<Value['status']>(initial ? 'ready' : 'loading');
  const refresh = useCallback(async () => {
    try { setData(await store.getSite()); setStatus('ready'); } catch { setStatus('failed'); }
  }, []);
  useEffect(() => { if (!initial) refresh(); }, [initial, refresh]);
  return <Context value={{ ...data, status, refresh }}>{children}</Context>;
}

// Sample terms must never pass for real ones, so on the live site these wait for the database.
export function Cancellation() {
  const { settings, status } = useSiteData();
  return status === 'ready' || store.demo ? settings.cancellation : 'Shown once availability loads.';
}
export function ContactLink() {
  const { settings: { contactEmail } } = useSiteData();
  return contactEmail ? <a href={`mailto:${contactEmail}`}>{contactEmail}</a> : null;
}
