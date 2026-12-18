import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  title: "Choose Your Section",
  description:
    "QueueLess has four sections - Patient, Staff, Hospital and Admin. Each has its own sign-in " +
      "and only shows what that role may see.",
  openGraph: {
    title: "Choose Your Section",
    description:
      "QueueLess has four sections - Patient, Staff, Hospital and Admin. Each has its own sign-in " +
      "and only shows what that role may see.",
    url: "/sections",
  },
  alternates: {
    canonical: "/sections",
  },
};

export default function SectionsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
