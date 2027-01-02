import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Patient Journey",
  description:
    "Trace a visit from reception to consultation: the current room, room history, and " +
      "milestone events for one visit id.",
  openGraph: {
    title: "Patient Journey",
    description:
      "Trace a visit from reception to consultation: the current room, room history, and " +
      "milestone events for one visit id.",
    url: "/journey",
  },
  alternates: {
    canonical: "/journey",
  },
};

export default function JourneyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
