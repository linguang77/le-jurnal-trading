/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Baseline hardening (OWASP-style). Sensitive endpoints add their own auth.
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
        { key: 'X-XSS-Protection', value: '0' },
      ],
    }];
  },
  transpilePackages: [
    '@tradelog/shared-types',
    '@tradelog/trading-engine',
    '@tradelog/analytics',
    '@tradelog/validation',
    '@tradelog/ui',
  ],
};

export default nextConfig;
