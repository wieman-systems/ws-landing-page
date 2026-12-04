import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep portfolio media on its dedicated static host and serve it on-brand.
  async rewrites() {
    return [{
      source: "/content-media/:path*",
      destination: "https://ws-film-review-f1bbe4.vercel.app/content-media/:path*",
    }];
  },
  async headers() {
    return [
      { source: '/content', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }] },
      { source: '/api/commerce/:path*', headers: [ { key: 'Cache-Control', value: 'no-store' }, { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'X-Content-Type-Options', value: 'nosniff' } ] },
      ...['onboarding', 'recover', 'buy'].map(path => ({ source: `/wieman-os/${path}`, headers: [ { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' } ] })),
    ];
  },
};

export default nextConfig;
