import type { NextConfig } from 'next';
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';

const config: NextConfig = {
  poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers: [
    { key: 'x-content-type-options', value: 'nosniff' },
    { key: 'referrer-policy', value: 'strict-origin-when-cross-origin' },
    { key: 'content-security-policy', value: "frame-ancestors 'none'" },
  ] }],
};
export default config;

if (process.env.NODE_ENV === 'development') initOpenNextCloudflareForDev();
