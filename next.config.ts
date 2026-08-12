import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
    ],
  },
  experimental: {
    // Generation can take a while; keep server actions permissive for uploads.
    serverActions: { bodySizeLimit: '25mb' },
  },
};

export default nextConfig;
