"use client";

import { useI18n } from "@/lib/i18n";

/**
 * Locale-aware skip link. Must be the first focusable element on the page and
 * targets the page's <main id="main">. Client component so a server page
 * (e.g. privacy) can share the same translated label.
 */
export default function SkipLink({ className = "" }: { className?: string }) {
  const { t } = useI18n();

  return (
    <a
      href="#main"
      className={`absolute left-4 top-4 z-50 -translate-y-24 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 shadow-lg transition motion-reduce:transition-none focus:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 ${className}`.trim()}
    >
      {t("a11y.skipToContent")}
    </a>
  );
}
