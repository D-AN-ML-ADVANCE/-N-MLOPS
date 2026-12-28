"use client";

import { useEffect } from "react";
import { useI18n } from "@/lib/i18n";

/**
 * Route-level error boundary for every page under the root layout.
 *
 * Next.js requires this file to be a Client Component. It receives the thrown
 * error and a `reset()` that re-renders the segment. The error object (message,
 * stack, digest) is logged for operators but never rendered: production users
 * must not see internals. Wording reuses the existing dictionary keys.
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
    <main
      role="alert"
      className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center"
    >
      <p className="text-6xl font-black text-slate-200" aria-hidden="true">
        !
      </p>

      <h1 className="mt-4 max-w-md text-2xl font-extrabold text-slate-950">
        {t("login.errorUnreachable")}
      </h1>

      <button
        type="button"
        onClick={() => reset()}
        className="mt-6 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {t("common.retry")}
      </button>
    </main>
  );
}
