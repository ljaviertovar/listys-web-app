import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  // Isolated browser verification can run alongside the normal development server.
  distDir: process.env.E2E_NEXT_DIST_DIR || '.next',
  experimental: {
    // The icon package re-exports ~4,700 modules from one barrel; rewriting its imports to the icons a file uses keeps the
    // first compile of every route from loading all of them. (lucide-react and radix-ui are already optimized by default.)
    optimizePackageImports: ['@hugeicons/core-free-icons', '@hugeicons/react'],
  },
  // Next leaves the AWS SDK out of the bundle and links it from node_modules. On Windows without the symlink privilege
  // (developer mode off) that link fails and Turbopack stops the whole dev server, so the SDK is bundled instead.
  transpilePackages: ['@aws-sdk/client-s3', '@aws-sdk/client-sqs', '@aws-sdk/s3-presigned-post', '@aws-sdk/s3-request-presigner'],
  async rewrites() {
    // The documented URL ends in `uploads:complete`; the route folder cannot, because a colon is not valid in a Windows file name.
    return [{ source: '/api/v1/tickets/:ticketId/uploads\\:complete', destination: '/api/v1/tickets/:ticketId/uploads-complete' }]
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
    ],
  },
};

export default nextConfig;
