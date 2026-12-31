import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Hospital Staff Console",
  description:
    "Hospital desk console: register outpatients, set priority, and keep department queues and " +
      "OPD availability in order.",
  openGraph: {
    title: "Hospital Staff Console",
    description:
      "Hospital desk console: register outpatients, set priority, and keep department queues and " +
      "OPD availability in order.",
    url: "/hospital",
  },
  alternates: {
    canonical: "/hospital",
  },
};

export default function HospitalLayout({ children }: { children: React.ReactNode }) {
  return children;
}
