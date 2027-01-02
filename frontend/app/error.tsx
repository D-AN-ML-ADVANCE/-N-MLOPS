"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import StatusScreen, { statusActionClass } from "@/components/StatusScreen";

/**
 * Route-level error boundary for every page under the root layout.
 *
 * Next.js requires this file to be a Client Component. It receives the thrown
 * error and a `reset()` that re-renders the segment. The error object
 * (message, stack, digest) is logged for operators but never rendered:
 * production users must not see internals.
 *
 * Copy reuses the existing plain-language state keys ("Something went wrong"
 * + a hint to try again), never the operator-facing error.offline* keys. The
 * user gets three clear exits: retry the segment, go home, or pick a section.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useI18n();

  useEffect(() => {
    // Keep the technical detail in the console, not on the screen.
    console.error("Unhandled render error:", error);
  }, [error]);

  return (
    <StatusScreen
      role="alert"
      glyph="!"
      title={t("state.errorTitle")}
      description={t("state.errorBody")}
    >
      <button
        type="button"
        onClick={() => reset()}
        className={statusActionClass.primary}
      >
        {t("common.retry")}
      </button>
      <Link href="/" className={statusActionClass.secondary}>
        {t("common.backHome")}
      </Link>
      <Link href="/sections" className={statusActionClass.secondary}>
        {t("sections.title")}
      </Link>
    </StatusScreen>
  );
}
