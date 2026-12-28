"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import SkipLink from "@/components/SkipLink";

/**
 * Static-export 404 page that doubles as a deep-link fallback.
 *
 * GitHub Pages serves 404.html for unknown URLs, and static exports emit no
 * HTML for dynamically addressed routes (e.g. /queue/42). This component
 * reads the real URL and routes back into the app so patient deep links
 * survive a static hosting environment.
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
    <>
      <SkipLink />
      <main id="main" className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
        <p className="text-6xl font-black text-slate-200">404</p>

        <h1 className="mt-4 text-2xl font-extrabold text-slate-950">
          {t("notFound.title")}
        </h1>

        <p className="mt-2 max-w-sm text-sm text-ink-subtle">
          {t("notFound.description")}
        </p>

        <Link
          href="/"
          className="mt-6 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {t("common.backHome")}
        </Link>
      </main>
    </>
  );
}
