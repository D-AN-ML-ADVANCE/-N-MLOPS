const DEFAULT_SITE_URL = "https://queueless-web-4i0a.onrender.com";

function siteOrigin(value: string | undefined): string {
  const raw = value?.trim();
  if (!raw || !/^https?:\/\/[^/\s]/i.test(raw)) return DEFAULT_SITE_URL;
  try {
    const url = new URL(raw);
    if (url.username || url.password) return DEFAULT_SITE_URL;
    return url.origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

export const SITE_URL = siteOrigin(process.env.NEXT_PUBLIC_SITE_URL);
