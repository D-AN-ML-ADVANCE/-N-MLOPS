"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import StatusScreen, { statusActionClass } from "@/components/StatusScreen";

/**
 * Static-export 404 page that doubles as a deep-link fallback.
 *
 * GitHub Pages serves 404.html for unknown URLs, and static exports emit no
 * HTML for dynamically addressed routes (e.g. /queue/42). This component
 * reads the real URL and routes back into the app so patient deep links
 * survive a static hosting environment. When the URL is not a known deep
 * link the user sees a plain-language message plus two ways forward: home
 * (primary) and the section chooser (secondary).
 */
export default function NotFoundBody() {
  const router = useRouter();
  const { t } = useI18n();

  useEffect(() => {
    const pathname = window.location.pathname.replace(/\/+$/, "");
    const segments = pathname.split("/").filter(Boolean);
    const search = window.location.search;
    const queueIndex = segments.lastIndexOf("queue");

    if (queueIndex !== -1 && queueIndex + 1 < segments.length) {
      const id = segments[queueIndex + 1];
      if (/^\d+$/.test(id) || id === "active") {
        router.replace(`/queue/${id}${search}`);
        return;
      }
    }

    if (segments[segments.length - 1] === "register") {
      router.replace(`/register${search}`);
      return;
    }

    if (segments[segments.length - 1] === "verify") {
      router.replace(`/verify${search}`);
      return;
    }
  }, [router]);

  return (
    <StatusScreen
      glyph="404"
      title={t("notFound.title")}
      description={t("notFound.description")}
    >
      <Link href="/" className={statusActionClass.primary}>
        {t("common.backHome")}
      </Link>
      <Link href="/sections" className={statusActionClass.secondary}>
        {t("sections.title")}
      </Link>
    </StatusScreen>
  );
}
