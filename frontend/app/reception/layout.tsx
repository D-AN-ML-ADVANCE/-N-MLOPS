import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  title: "Quầy lễ tân",
  description: "Quầy lễ tân · QueueLess",
  openGraph: {
    title: "Quầy lễ tân",
    description: "Quầy lễ tân · QueueLess",
    url: "/reception",
  },
  alternates: {
    canonical: "/reception",
  },
};

export default function ReceptionLayout({ children }: { children: React.ReactNode }) {
  return children;
}
