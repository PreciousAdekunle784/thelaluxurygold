import path from "node:path";
import type { NextConfig } from "next";

// LLG_SELF_HOSTED=1 builds the site for our own hosting (Namecheap, see docs/namecheap-hosting.md): a standalone server
// that runs with plain Node.js, and a cache handler that keeps the host's several processes in step. Vercel builds
// leave it unset and stay exactly as before.
const selfHosted = process.env.LLG_SELF_HOSTED === "1";

const nextConfig: NextConfig = {
  ...(selfHosted
    ? {
        output: "standalone" as const,
        cacheHandlers: { default: path.join(process.cwd(), "hosting", "cache-handler.cjs") },
      }
    : {}),
  cacheComponents: true,
  // The HEIC decoder loads its own WebAssembly at runtime; keep it out of the server bundle.
  serverExternalPackages: ["heic-decode", "libheif-js"],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Let browsers and the CDN reuse images and the hero film between visits
  // (file names are stable, so a week plus background revalidation is a safe balance).
  async headers() {
    const longCache = [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" }];
    // On our own hosting, LiteSpeed (the host's web server) keeps a copy of these files and serves them itself,
    // so they never queue behind the site's Node.js process. Their names change whenever their content does.
    const liteSpeed = (seconds: number) => (selfHosted ? [{ key: "X-LiteSpeed-Cache-Control", value: `public,max-age=${seconds}` }] : []);
    return [
      { source: "/videos/:path*", headers: [...longCache, ...liteSpeed(604800)] },
      { source: "/images/:path*", headers: [...longCache, ...liteSpeed(604800)] },
      ...(selfHosted ? [{ source: "/_next/static/:path*", headers: liteSpeed(31536000) }] : []),
    ];
  },
  // The returns & exchanges page was removed; send old links and bookmarks to the homepage.
  async redirects() {
    return [
      { source: "/returns", destination: "/", permanent: true },
      // On our own hosting, send the bare domain to www (on Vercel the domain settings did this).
      ...(selfHosted
        ? [{ source: "/:path*", has: [{ type: "host" as const, value: "laluxurygoldworld.com" }], destination: "https://www.laluxurygoldworld.com/:path*", permanent: true }]
        : []),
    ];
  },
  images: {
    // Sizes are made by the site's own /img route (src/app/img/route.ts), not Vercel's metered Image Optimization,
    // whose monthly allowance ran out and left photos blank.
    loader: "custom",
    loaderFile: "./src/lib/image-loader.ts",
  },
  experimental: {
    // Upgrade reminders for security advisories only (Next.js's default, made explicit).
    agentUpgrade: "security",
    // Admin image uploads go through a Server Action (images are resized server-side).
    serverActions: { bodySizeLimit: "16mb" },
    proxyClientMaxBodySize: "16mb",
  },
};

export default nextConfig;
