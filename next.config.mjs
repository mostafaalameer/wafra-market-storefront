/** @type {import('next').NextConfig} */
const r2PublicBaseUrl =
  process.env.R2_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL || '';

const extraPatterns = [];
if (r2PublicBaseUrl) {
  try {
    const parsed = new URL(r2PublicBaseUrl);
    extraPatterns.push({
      protocol: parsed.protocol.replace(':', ''),
      hostname: parsed.hostname,
    });
  } catch {
    // Ignore invalid URL
  }
}

const nextConfig = {
  reactStrictMode: true,
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 86400,
    deviceSizes: [384, 480, 640, 750, 828, 1080],
    imageSizes: [64, 96, 128, 192, 256, 384],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'pub-*.r2.dev',
      },
      {
        protocol: 'https',
        hostname: '*.r2.dev',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      ...extraPatterns,
    ],
  },
};

export default nextConfig;
