"use client";

import { useEffect } from "react";

/**
 * Root error boundary. Unlike app/error.tsx, this component replaces the root
 * layout when the layout itself throws, so it MUST render its own <html>/<body>
 * and MUST NOT use `useI18n`: the language provider (or anything above it) may
 * be exactly what crashed. Copy is a short English literal on purpose — no i18n
 * key is added, and no technical detail (message/stack/digest) is rendered.
 * Inline styles are used because the global stylesheet may not have loaded.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Keep the technical detail in the console, never on the screen.
    console.error("Unhandled root error:", error);
  }, [error]);

  return (
    <html lang="en" style={{ colorScheme: "light" }}>
      <body style={{ margin: 0 }}>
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
            fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
            background: "#f6f9fc",
            color: "#0f172a",
          }}
        >
          <p
            aria-hidden="true"
            style={{ margin: 0, fontSize: "3.75rem", fontWeight: 900, color: "#e2e8f0" }}
          >
            !
          </p>

          <h1 style={{ margin: "1rem 0 0", maxWidth: "28rem", fontSize: "1.5rem", fontWeight: 800 }}>
            Something went wrong. Please try again.
          </h1>

          <button
            type="button"
            onClick={() => reset()}
            style={{
              marginTop: "1.5rem",
              border: 0,
              borderRadius: "0.75rem",
              background: "#1d4ed8",
              color: "#ffffff",
              padding: "0.75rem 1.25rem",
              fontSize: "0.875rem",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Retry
          </button>
        </main>
      </body>
    </html>
  );
}
