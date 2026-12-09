// Plain .mjs on purpose: the TypeScript config loader needs Next's native SWC binary,
// which Windows Application Control blocks on this machine (see docs/setup-guide.md).

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The Cloudflare quick tunnel serves the dev site from a random *.trycloudflare.com host.
  allowedDevOrigins: ["*.trycloudflare.com"],
  experimental: {
    // Next's proxy buffers request bodies and truncates them at 10 MB by default, which breaks
    // photo uploads (limit: 15 MB per file). 20 MB leaves room for multipart overhead.
    middlewareClientMaxBodySize: "20mb",
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // Invitation tokens live in the URL (/join/<token>): never leak them through the Referer header.
          { key: "Referrer-Policy", value: "no-referrer" },
          // The camera is used by this site only (selfie registration); no microphone/location.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  async rewrites() {
    // The browser only talks to Next.js; /api/* is proxied to FastAPI. This keeps cookies
    // same-origin (no CORS) and hides the backend address from the client.
    const backend = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
};

export default nextConfig;