import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Required for `output: export` (Cloudflare Pages builds).
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Patient identity (OTP/token flows) and staff portals should not be
        // indexed; the public transparency pages are the SEO surface.
        disallow: ["/queue/", "/verify", "/register", "/doctor", "/hospital", "/admin", "/login", "/journey", "/reception"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
