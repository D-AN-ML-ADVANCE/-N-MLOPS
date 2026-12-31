import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Required for `output: export` (Cloudflare Pages builds).
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const routes: Array<{ path: string; priority: number; changeFrequency: "hourly" | "weekly" | "monthly" }> = [
    { path: "/", priority: 1, changeFrequency: "weekly" },
    { path: "/opds", priority: 0.9, changeFrequency: "hourly" },
    { path: "/check-token", priority: 0.8, changeFrequency: "monthly" },
    { path: "/sections", priority: 0.8, changeFrequency: "weekly" },
    { path: "/clinic-2d", priority: 0.7, changeFrequency: "monthly" },
    { path: "/clinic-2d/classic", priority: 0.7, changeFrequency: "monthly" },
    { path: "/privacy", priority: 0.3, changeFrequency: "monthly" },
  ];

  return routes.map((route) => ({
    url: `${SITE_URL}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
