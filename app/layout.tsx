import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/jost';
import { OPEN } from '@/lib/phase';
import { BRAND } from '@/lib/site';
import './globals.css';

export const metadata: Metadata = { title: BRAND, description: OPEN ? 'Private homes in Cabo San Lucas and nearby. Book direct with the owners.' : 'A private condo in Cabo San Lucas. Book direct with the owners.', icons: { icon: [{ url: '/favicon.ico', sizes: '48x48' }, { url: '/brand/icon.svg', type: 'image/svg+xml' }], apple: '/brand/apple-icon.png' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#f1ede4' };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning><body>{children}</body></html>;
}
