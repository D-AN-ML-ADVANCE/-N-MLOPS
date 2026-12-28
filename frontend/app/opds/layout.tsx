import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  title: "Tình hình các khoa",
  description: "Tình hình các khoa · QueueLess",
  openGraph: {
    title: "Tình hình các khoa",
    description: "Tình hình các khoa · QueueLess",
    url: "/opds",
  },
  alternates: {
    canonical: "/opds",
  },
};

export default function OpdsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
