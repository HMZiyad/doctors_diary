import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: ['@dental-crm/ui', '@dental-crm/shared'],
  poweredByHeader: false,
  devIndicators: false,
};

export default nextConfig;
