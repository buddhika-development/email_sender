import type { NextConfig } from "next";

// Where the Flask server is. The browser only ever talks to Next.js, so the
// session cookie stays on one origin.
const apiUrl = process.env.API_URL ?? "http://127.0.0.1:5000";

const nextConfig: NextConfig = {
  experimental: {
    // the proxy gives up after 30 seconds by default; the AI can take longer to answer
    proxyTimeout: 120_000,
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
