import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers: [
    { key: 'x-content-type-options', value: 'nosniff' },
    { key: 'strict-transport-security', value: 'max-age=31536000' },
    { key: 'referrer-policy', value: 'strict-origin-when-cross-origin' },
    { key: 'content-security-policy', value: "frame-ancestors 'none'" },
  ] }],
};
export default config;
