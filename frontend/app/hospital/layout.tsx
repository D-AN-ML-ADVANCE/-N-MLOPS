import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  title: "Quản lý bệnh viện",
  description: "Quản lý bệnh viện · QueueLess",
  openGraph: {
    title: "Quản lý bệnh viện",
    description: "Quản lý bệnh viện · QueueLess",
    url: "/hospital",
  },
  alternates: {
    canonical: "/hospital",
  },
};

export default function HospitalLayout({ children }: { children: React.ReactNode }) {
  return children;
}
