import type { NextConfig } from "next";

const isExport = process.env.STATIC_EXPORT === "true" || process.env.CF_PAGES === "1";

// GitHub Pages serves project sites from a subpath (/<repo>/) and only
// resolves directory URLs to their index.html, so the export needs a basePath
// and trailing slashes for every route.
const isGithubPages = process.env.GITHUB_PAGES === "true";
const REPO_NAME = "Hospital-Management";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Static deployments use public/_headers. Next cannot apply headers in export mode.
  ...(!isExport ? {
    async headers() {
      return [{ source: "/:path*", headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
      ] }];
    },
  } : {}),
  turbopack: { root: __dirname },
  env: { NEXT_PUBLIC_RECOVERY_BASE: isGithubPages ? `/${REPO_NAME}` : "" },
  ...(isExport ? { output: "export" as const } : {}),
  ...(isGithubPages
    ? { basePath: `/${REPO_NAME}`, trailingSlash: true }
    : {}),
  // The dev docs and .env.local reference the API and app via 127.0.0.1.
  // Without this, Next 16 blocks the /_next/hmr socket as "cross-origin"
  // for that host and React hydration silently dies (pages render their
  // SSR shell but never attach handlers — buttons, forms and fetches are
  // all dead). localhost is implicitly allowed.
  ...(isExport ? {} : { allowedDevOrigins: ["127.0.0.1"] }),
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
