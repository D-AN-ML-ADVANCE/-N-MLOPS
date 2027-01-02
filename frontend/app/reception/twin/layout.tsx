import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
// A deeper segment wins, so /reception/twin no longer inherits /reception.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Coordination Map | QueueLess",
  description:
    "Staff-only live coordination twin: room-by-room readiness, current tokens, and the " +
      "real-time snapshot stream for the OPD dispatch flow.",
  openGraph: {
    title: "Coordination Map | QueueLess",
    description:
      "Staff-only live coordination twin: room-by-room readiness, current tokens, and the " +
      "real-time snapshot stream for the OPD dispatch flow.",
    url: "/reception/twin",
  },
  alternates: {
    canonical: "/reception/twin",
  },
};

export default function ReceptionTwinLayout({ children }: { children: React.ReactNode }) {
  return children;
}
