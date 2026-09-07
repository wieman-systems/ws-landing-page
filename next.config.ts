import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: '/api/commerce/:path*', headers: [ { key: 'Cache-Control', value: 'no-store' }, { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'X-Content-Type-Options', value: 'nosniff' } ] },
      ...['onboarding', 'recover', 'buy'].map(path => ({ source: `/wieman-os/${path}`, headers: [ { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' } ] })),
    ];
  },
};

export default nextConfig;
