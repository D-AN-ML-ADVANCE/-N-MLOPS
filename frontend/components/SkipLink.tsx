"use client";

import { useI18n } from "@/lib/i18n";

/**
 * Locale-aware skip link. Must be the first focusable element on the page and
 * targets the page's <main id="main">. Client component so a server page
 * (e.g. privacy) can share the same translated label.
 *
 * Kept off-screen with a transform (not display:none) so it stays focusable.
 * On focus it lands on-screen at 44px tall with the shared focus ring, which
 * uses the scheme-aware --ui-focus token so it stays visible in dark mode.
 */
export default function SkipLink({ className = "" }: { className?: string }) {
  const { t } = useI18n();

  return (
    <a
      href="#main"
      className={`focus-ring absolute left-4 top-4 z-50 inline-flex min-h-11 -translate-y-24 items-center rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-lg transition-transform motion-reduce:transition-none hover:bg-blue-700 focus:translate-y-0 ${className}`.trim()}
    >
      {t("a11y.skipToContent")}
    </a>
  );
}
