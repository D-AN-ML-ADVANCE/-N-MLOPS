"use client";

import ThemePicker from "@/components/ThemePicker";
import { useEffect } from "react";

/**
 * Root error boundary. Unlike app/error.tsx, this component replaces the root
 * layout when the layout itself throws, so it MUST render its own <html>/<body>
 * and MUST NOT use `useI18n`: the language provider (or anything above it) may
 * be exactly what crashed. Copy is a short English literal on purpose, no i18n
 * key is added, and no technical detail (message/stack/digest) is rendered.
 *
 * Inline styles are used because the global stylesheet may not have loaded.
 * The visual language mirrors the route error and 404 screens: one centered
 * column, an aria-hidden glyph, one h1, one plain-language line, and the same
 * action stack (retry primary; home and sections secondary). Plain anchors are
 * used for navigation so this screen never depends on the app router.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const base = process.env.NEXT_PUBLIC_RECOVERY_BASE ?? "";
  useEffect(() => {
    // Keep the technical detail in the console, never on the screen.
    console.error("Unhandled root error:", error);
  }, [error]);

  return (
    <html lang="en" suppressHydrationWarning>
      <head><style>{`html {color-scheme:light} html[data-theme=dark] {color-scheme:dark}`}</style></head>
      <body style={{ margin: 0 }}>
        <ThemePicker locale="en" />
        <main
          role="alert"
          style={{
            minHeight: "100vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "0 1.5rem",
            textAlign: "center",
            fontFamily:
              'system-ui, -apple-system, "Segoe UI", Roboto, Arial, Helvetica, sans-serif',
            background: "light-dark(#f6f9fc, #0b1220)",
            color: "light-dark(#0f172a, #e5ecf6)",
          }}
        >
          <div style={{ width: "100%", maxWidth: "28rem" }}>
            <p
              aria-hidden="true"
              style={{
                margin: 0,
                fontSize: "3.75rem",
                lineHeight: 1,
                fontWeight: 900,
                color: "#e2e8f0",
              }}
            >
              !
            </p>

            <h1
              style={{
                margin: "1.25rem 0 0",
                fontSize: "1.5rem",
                lineHeight: 1.3,
                fontWeight: 800,
              }}
            >
              Something went wrong
            </h1>

            <p
              style={{
                margin: "0.75rem 0 0",
                fontSize: "0.875rem",
                lineHeight: 1.6,
                color: "light-dark(#45556c, #bdcbe0)",
              }}
            >
              This screen could not finish loading. Try again, or go back to a
              page that still works.
            </p>

            <div
              style={{
                marginTop: "2rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.75rem",
              }}
            >
              <button
                type="button"
                onClick={() => reset()}
                style={{
                  minHeight: "44px",
                  border: 0,
                  borderRadius: "0.75rem",
                  background: "#155dfc",
                  color: "#ffffff",
                  padding: "0.75rem 1.25rem",
                  fontSize: "0.875rem",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Retry
              </button>
              <a
                href={`${base}/`}
                style={{
                  minHeight: "44px",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxSizing: "border-box",
                  borderRadius: "0.75rem",
                  border: "1px solid #e2e8f0",
                  background: "light-dark(#ffffff, #152239)",
                  color: "light-dark(#45556c, #bdcbe0)",
                  padding: "0.75rem 1.25rem",
                  fontSize: "0.875rem",
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                Back to Home
              </a>
              <a
                href={`${base}/sections`}
                style={{
                  minHeight: "44px",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxSizing: "border-box",
                  borderRadius: "0.75rem",
                  border: "1px solid #e2e8f0",
                  background: "light-dark(#ffffff, #152239)",
                  color: "light-dark(#45556c, #bdcbe0)",
                  padding: "0.75rem 1.25rem",
                  fontSize: "0.875rem",
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                Choose your section
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
