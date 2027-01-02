"use client";

import type { ReactNode } from "react";
import SkipLink from "@/components/SkipLink";

/**
 * Shared shell for the full-page status screens (404, route error).
 *
 * Keeps one visual language across states: the same centered frame, the same
 * oversized aria-hidden glyph, one h1, a plain-language body line, and a
 * consistent action stack. The pages own the copy and the actions; this
 * component only lays them out and provides the skip link + <main id="main">
 * landmark so every route keeps the same skip-navigation contract.
 */
export default function StatusScreen({
  glyph,
  glyphClassName = "text-slate-200",
  title,
  description,
  children,
  role,
}: {
  glyph: string;
  glyphClassName?: string;
  title: string;
  description: string;
  children: ReactNode;
  role?: "alert";
}) {
  return (
    <>
      <SkipLink />
      <main
        id="main"
        role={role}
        className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-16 text-center text-ink"
      >
        <div className="flex w-full max-w-md flex-col items-center">
          <p
            aria-hidden="true"
            className={`text-6xl font-black leading-none ${glyphClassName}`}
          >
            {glyph}
          </p>

          <h1 className="mt-5 text-2xl font-extrabold leading-snug tracking-tight text-ink sm:text-3xl">
            {title}
          </h1>

          <p className="mt-3 text-sm leading-6 text-ink-muted">{description}</p>

          <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:min-w-64">
            {children}
          </div>
        </div>
      </main>
    </>
  );
}

/** Shared action styles so primary/secondary look identical across states. */
export const statusActionClass = {
  primary:
    "focus-ring inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors motion-reduce:transition-none hover:bg-blue-700",
  secondary:
    "focus-ring inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface px-5 py-3 text-sm font-bold text-ink-muted transition-colors motion-reduce:transition-none hover:border-border-strong hover:text-ink",
} as const;
