import type { Metadata } from "next";
import NotFoundBody from "./not-found-body";

// Root not-found is a server component so Next can read its own metadata for
// the synthetic /_not-found page instead of inheriting the site default title
// from app/layout.tsx. The interactive deep-link fallback lives in the client
// component.
//
// alternates is an empty object on purpose: an error page must not declare a
// canonical, and omitting the key would inherit the home "/" canonical from
// app/layout.tsx (Next only overrides alternates when the segment defines it).
export const metadata: Metadata = {
  title: "Page Not Found",
  description:
    "The page you requested does not exist or has moved. Return to QueueLess to check live OPD queues, sign in to your section, or get a token.",
  openGraph: {
    title: "Page Not Found",
    description:
      "The page you requested does not exist or has moved. Return to QueueLess to check live OPD queues, sign in to your section, or get a token.",
  },
  alternates: {},
};

export default function NotFound() {
  return <NotFoundBody />;
}
