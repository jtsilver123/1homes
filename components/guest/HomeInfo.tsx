'use client';
import type { ReactNode } from 'react';
import { homeOf, type Room } from '@/lib/site';
import { useSiteData } from './SiteData';

export const useHome = () => homeOf(useSiteData().settings);

/** The owners' own words, from the admin's Home page. */
export const HomeText = ({ k }: { k: 'name' | 'beds' | 'amenities' }) => <>{useHome()[k]}</>;

/** The owners' photo of a room, or the drawing until there is one. */
export function Photo({ room, alt, eager, children }: { room: Room; alt: string; eager?: boolean; children: ReactNode }) {
  const src = useHome().photos[room];
  return src ? <img className="ph" src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} /> : children;
}
