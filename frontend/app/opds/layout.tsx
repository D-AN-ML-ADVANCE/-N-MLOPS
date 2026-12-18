import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  title: "Live OPD Board",
  description:
    "Public OPD board: every department with its doctor, consultation room, timing, queue " +
      "length and the token currently being served.",
  openGraph: {
    title: "Live OPD Board",
    description:
      "Public OPD board: every department with its doctor, consultation room, timing, queue " +
      "length and the token currently being served.",
    url: "/opds",
  },
  alternates: {
    canonical: "/opds",
  },
};

export default function OpdsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
