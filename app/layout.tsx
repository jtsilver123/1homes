import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/jost';
import { SITE } from '@/lib/site';
import './globals.css';

export const metadata: Metadata = {
  title: `${SITE.home.name} Cabo`,
  description: 'A three-bedroom ocean view home above Médano Beach in Cabo San Lucas. Book direct with the owners.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#f1ede4' };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning><body>{children}</body></html>;
}
