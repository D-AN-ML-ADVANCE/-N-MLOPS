import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  title: "Tra cứu số khám",
  description: "Tra cứu số khám · QueueLess",
  openGraph: {
    title: "Tra cứu số khám",
    description: "Tra cứu số khám · QueueLess",
    url: "/check-token",
  },
  alternates: {
    canonical: "/check-token",
  },
};

export default function CheckTokenLayout({ children }: { children: React.ReactNode }) {
  return children;
}
